import type { Server as HttpServer } from 'node:http';
import type { WsMessageEnvelope } from '@krikbuzz/shared';
import { WebSocketServer } from 'ws';

/**
 * Native WebSocket server foundation for the required contract:
 *   ws://<host>:<port>/ws?matchId=<id>&since=<seq>
 *
 * Phase 1 only establishes the endpoint skeleton and connection envelope.
 * Live ball broadcast, reconnect replay from PostgreSQL, and fan chat are added in later phases.
 */
export function attachWebSocketServer(server: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({
    server,
    path: '/ws',
  });

  wss.on('connection', (socket, req) => {
    const requestUrl = new URL(req.url ?? '/ws', 'http://localhost');
    const matchId = requestUrl.searchParams.get('matchId') ?? undefined;
    const rawSince = requestUrl.searchParams.get('since');
    const parsedSince = rawSince !== null ? Number.parseInt(rawSince, 10) : undefined;
    const since =
      parsedSince !== undefined && Number.isInteger(parsedSince) && parsedSince >= 0
        ? parsedSince
        : undefined;

    const welcome: WsMessageEnvelope<{ status: string; since?: number }> = {
      type: 'connection.ack',
      matchId,
      seq: since,
      timestamp: new Date().toISOString(),
      payload: {
        status: 'connected',
        since,
      },
    };

    socket.send(JSON.stringify(welcome));

    socket.on('error', (error) => {
      console.error('[ws] Socket error:', error.message);
    });
  });

  return wss;
}
