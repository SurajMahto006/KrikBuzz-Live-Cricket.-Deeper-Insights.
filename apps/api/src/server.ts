import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { chatService } from './services/chat.service.js';
import { commentaryService } from './services/commentary.service.js';
import { DEMO_MATCH_ID } from './services/demo-match.fixture.js';
import { inningsSummaryService } from './services/innings-summary.service.js';
import { matchService } from './services/match.service.js';
import { createMatchSimulator } from './services/simulator.service.js';
import { attachWebSocketServer } from './ws/server.js';

const app = createApp({ matchService });
const server = createServer(app);
const wsHub = attachWebSocketServer(server, {
  getBallsSince: (matchId, since) => matchService.getBallsSince(matchId, since),
});

matchService.setBallListener((ball) => {
  wsHub.broadcastBall(ball);
  // Skip Gemini commentary for repeated demo cycles after cycle 1 to avoid unbounded API usage.
  if (ball.matchId === DEMO_MATCH_ID && (ball.cycleNumber ?? 1) > 1) {
    return;
  }
  // Fire-and-forget: never blocks ball persistence, simulator, or WS ball delivery.
  commentaryService.enqueueForBall(ball);
});

matchService.setInningsEndedListener((match, innings) => {
  // Skip Gemini innings recaps for repeated demo cycles after cycle 1.
  if (match.id === DEMO_MATCH_ID && (match.cycleNumber ?? 1) > 1) {
    return;
  }
  // Fire-and-forget: never blocks scoring, simulator, or WS delivery.
  inningsSummaryService.enqueueForInnings(match.id, innings, match.cycleNumber);
});

commentaryService.setCommentaryListener((commentary) => {
  wsHub.broadcastCommentary(commentary);
});

inningsSummaryService.setSummaryListener((summary) => {
  wsHub.broadcastInningsSummary(summary);
});

chatService.setMessageListener((message) => {
  wsHub.broadcastChat(message);
});

const simulatorEnabled =
  env.SIMULATOR_ENABLED ?? (env.NODE_ENV !== 'test' && Boolean(env.DATABASE_URL));

const demoSimulator = simulatorEnabled
  ? createMatchSimulator({
      intervalMs: env.SIMULATOR_INTERVAL_MS,
      matchService,
      loop: true,
    })
  : null;

function warnOptionalConfig(): void {
  const missing: string[] = [];
  if (!env.DATABASE_URL) missing.push('DATABASE_URL');
  if (!env.JWT_SECRET) missing.push('JWT_SECRET');
  if (!env.GEMINI_API_KEY) missing.push('GEMINI_API_KEY');

  if (missing.length > 0) {
    console.warn(`[api] Optional environment variables not set: ${missing.join(', ')}`);
  }
}

server.listen(env.PORT, () => {
  warnOptionalConfig();
  console.log(`[api] Krikbuzz Live API listening on http://localhost:${env.PORT}`);
  console.log(`[api] WebSocket endpoint ready at ws://localhost:${env.PORT}/ws`);

  if (demoSimulator) {
    void demoSimulator.start().catch((err) => {
      console.error('[simulator] Failed to start demo simulator:', err);
    });
  }

  if (env.DATABASE_URL && env.NODE_ENV !== 'test') {
    void inningsSummaryService.recoverPendingSummaries();
  }
});

let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`[api] Received ${signal}. Shutting down gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error('[api] Forced exit after shutdown timeout.');
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  if (demoSimulator) {
    await demoSimulator.stop();
  }

  matchService.setBallListener(null);
  matchService.setInningsEndedListener(null);
  commentaryService.setCommentaryListener(null);
  inningsSummaryService.setSummaryListener(null);
  chatService.setMessageListener(null);
  await wsHub.close();

  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });

  await prisma.$disconnect();
  console.log('[api] Shutdown complete.');
  process.exit(0);
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
