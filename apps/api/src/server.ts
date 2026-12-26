import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { chatService } from './services/chat.service.js';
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
