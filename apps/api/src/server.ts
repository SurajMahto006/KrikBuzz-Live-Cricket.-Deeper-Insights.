import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { attachWebSocketServer } from './ws/server.js';

const app = createApp();
const server = createServer(app);
const wss = attachWebSocketServer(server);

function warnOptionalPhase1Config(): void {
  const missing: string[] = [];
  if (!env.DATABASE_URL) missing.push('DATABASE_URL');
  if (!env.JWT_SECRET) missing.push('JWT_SECRET');
  if (!env.GEMINI_API_KEY) missing.push('GEMINI_API_KEY');

  if (missing.length > 0) {
    console.warn(
      `[api] Phase 1 notice — optional environment variables not set: ${missing.join(', ')}`,
    );
  }
}

server.listen(env.PORT, () => {
  warnOptionalPhase1Config();
  console.log(`[api] Krikbuzz Live API listening on http://localhost:${env.PORT}`);
  console.log(`[api] WebSocket endpoint ready at ws://localhost:${env.PORT}/ws`);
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

  for (const client of wss.clients) {
    client.close(1001, 'Server shutting down');
  }

  await new Promise<void>((resolve) => {
    wss.close(() => resolve());
  });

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
