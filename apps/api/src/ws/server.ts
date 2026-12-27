import type { Server as HttpServer } from 'node:http';
import type {
  BallCommentaryDto,
  ChatMessageDto,
  InningsSummaryDto,
  MatchBall,
  WsBallMessage,
  WsChatMessage,
  WsCommentaryMessage,
  WsInningsSummaryMessage,
  WsMessageEnvelope,
} from '@krikbuzz/shared';
import { WebSocket, WebSocketServer } from 'ws';

const MATCH_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const HEARTBEAT_INTERVAL_MS = 30_000;

export interface WebSocketHubOptions {
  /**
   * Loads persisted balls with sequenceNumber > since ordered ascending.
   * Optional so Phase 1 connection-ack-only tests remain backwards-compatible.
   */
  getBallsSince?: (matchId: string, since: number) => Promise<MatchBall[]>;
  /**
   * Optional hook to validate whether a match exists before replaying.
   */
  heartbeatIntervalMs?: number;
}

export interface WebSocketHub {
  readonly wss: WebSocketServer;
  broadcastBall(ball: MatchBall): void;
  broadcastChat(message: ChatMessageDto): void;
  broadcastCommentary(commentary: BallCommentaryDto): void;
  broadcastInningsSummary(summary: InningsSummaryDto): void;
  getClientCount(matchId?: string): number;
  close(): Promise<void>;
}

interface ClientEntry {
  socket: WebSocket;
  matchId: string;
  isAlive: boolean;
  replaying: boolean;
  lastSentSeq: number;
  liveBuffer: WsBallMessage[];
}

function safeSend(socket: WebSocket, payload: string): boolean {
  if (socket.readyState !== WebSocket.OPEN) {
    return false;
  }
  try {
    socket.send(payload);
    return true;
  } catch (err) {
    console.error('[ws] Send failed for client:', err instanceof Error ? err.message : err);
    return false;
  }
}

function sendErrorAndClose(socket: WebSocket, code: string, message: string): void {
  const errorFrame: WsMessageEnvelope<{ code: string; message: string }> = {
    type: 'error',
    timestamp: new Date().toISOString(),
    payload: { code, message },
  };
  safeSend(socket, JSON.stringify(errorFrame));
  try {
    socket.close(1008, code);
  } catch {
    // Ignore close errors on already-terminated sockets
  }
}

function toWsBallMessage(ball: MatchBall): WsBallMessage {
  return {
    type: 'ball',
    matchId: ball.matchId,
    seq: ball.sequenceNumber,
    timestamp: new Date().toISOString(),
    payload: ball,
  };
}

/**
 * Native RFC 6455 WebSocket hub for:
 *   ws://<host>:<port>/ws?matchId=<id>&since=<seq>
 *
 * Replay/live handoff guarantee:
 *   1. Register client with `replaying = true` BEFORE any async DB read.
 *   2. Any live ball emitted during the replay query is buffered in `liveBuffer`.
 *   3. After `getBallsSince` resolves, merge replay + buffer by `seq`, sort ascending,
 *      emit every message with `seq > lastSentSeq`, then flip `replaying = false`.
 */
export function attachWebSocketServer(
  server: HttpServer,
  options: WebSocketHubOptions = {},
): WebSocketHub {
  const wss = new WebSocketServer({
    server,
    path: '/ws',
  });

  const rooms = new Map<string, Set<ClientEntry>>();
  const heartbeatMs = options.heartbeatIntervalMs ?? HEARTBEAT_INTERVAL_MS;

  function addToRoom(entry: ClientEntry): void {
    let room = rooms.get(entry.matchId);
    if (!room) {
      room = new Set<ClientEntry>();
      rooms.set(entry.matchId, room);
    }
    room.add(entry);
  }

  function removeFromRoom(entry: ClientEntry): void {
    const room = rooms.get(entry.matchId);
    if (!room) return;
    room.delete(entry);
    if (room.size === 0) {
      rooms.delete(entry.matchId);
    }
  }

  async function runReplayAndHandoff(entry: ClientEntry, since: number): Promise<void> {
    if (!options.getBallsSince) {
      entry.replaying = false;
      return;
    }

    try {
      const missedBalls = await options.getBallsSince(entry.matchId, since);
      if (entry.socket.readyState !== WebSocket.OPEN) {
        return;
      }

      // Merge persisted replay balls with any live balls buffered during the async query.
      const merged = new Map<number, WsBallMessage>();
      for (const ball of missedBalls) {
        merged.set(ball.sequenceNumber, toWsBallMessage(ball));
      }
      for (const bufferedMsg of entry.liveBuffer) {
        merged.set(bufferedMsg.seq, bufferedMsg);
      }

      const orderedSeqs = Array.from(merged.keys()).sort((a, b) => a - b);
      for (const seq of orderedSeqs) {
        if (seq <= entry.lastSentSeq) continue;
        const msg = merged.get(seq);
        if (!msg) continue;
        if (safeSend(entry.socket, JSON.stringify(msg))) {
          entry.lastSentSeq = seq;
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Replay failed';
      safeSend(
        entry.socket,
        JSON.stringify({
          type: 'error',
          matchId: entry.matchId,
          timestamp: new Date().toISOString(),
          payload: { code: 'REPLAY_FAILED', message },
        }),
      );
    } finally {
      entry.liveBuffer = [];
      entry.replaying = false;
    }
  }

  wss.on('connection', (socket, req) => {
    const requestUrl = new URL(req.url ?? '/ws', 'http://localhost');
    const matchId = requestUrl.searchParams.get('matchId')?.trim() ?? '';

    if (!matchId || !MATCH_ID_PATTERN.test(matchId)) {
      sendErrorAndClose(
        socket,
        'INVALID_MATCH_ID',
        'Query parameter "matchId" is required and must be alphanumeric, hyphen, or underscore',
      );
      return;
    }

    const rawSince = requestUrl.searchParams.get('since');
    let since: number | undefined;
    if (rawSince !== null && rawSince !== '') {
      if (!/^\d+$/.test(rawSince)) {
        sendErrorAndClose(
          socket,
          'INVALID_SINCE',
          'Query parameter "since" must be a non-negative integer',
        );
        return;
      }
      const parsed = Number.parseInt(rawSince, 10);
      if (!Number.isSafeInteger(parsed) || parsed < 0) {
        sendErrorAndClose(
          socket,
          'INVALID_SINCE',
          'Query parameter "since" must be a non-negative integer',
        );
        return;
      }
      since = parsed;
    }

    const entry: ClientEntry = {
      socket,
      matchId,
      isAlive: true,
      replaying: since !== undefined && Boolean(options.getBallsSince),
      lastSentSeq: since ?? 0,
      liveBuffer: [],
    };

    // Register BEFORE any async replay query so no live ball can slip through the gap.
    addToRoom(entry);

    socket.on('pong', () => {
      entry.isAlive = true;
    });

    socket.on('message', (data) => {
      const rawText = data.toString();
      try {
        JSON.parse(rawText);
      } catch {
        safeSend(
          socket,
          JSON.stringify({
            type: 'error',
            matchId,
            timestamp: new Date().toISOString(),
            payload: { code: 'INVALID_MESSAGE', message: 'Messages must be valid JSON' },
          }),
        );
      }
    });

    socket.on('close', () => {
      removeFromRoom(entry);
    });

    socket.on('error', (error) => {
      console.error(`[ws:${matchId}] Socket error:`, error.message);
      removeFromRoom(entry);
    });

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

    safeSend(socket, JSON.stringify(welcome));

    if (since !== undefined && options.getBallsSince) {
      void runReplayAndHandoff(entry, since);
    }
  });

  const heartbeat = setInterval(() => {
    for (const room of rooms.values()) {
      for (const entry of room) {
        if (!entry.isAlive) {
          removeFromRoom(entry);
          entry.socket.terminate();
          continue;
        }
        entry.isAlive = false;
        try {
          entry.socket.ping();
        } catch {
          removeFromRoom(entry);
        }
      }
    }
  }, heartbeatMs);
  heartbeat.unref();

  return {
    wss,

    broadcastBall(ball) {
      const room = rooms.get(ball.matchId);
      if (!room || room.size === 0) return;

      const message = toWsBallMessage(ball);
      const serialized = JSON.stringify(message);

      for (const entry of Array.from(room)) {
        if (entry.socket.readyState !== WebSocket.OPEN) {
          removeFromRoom(entry);
          continue;
        }

        if (entry.replaying) {
          entry.liveBuffer.push(message);
          continue;
        }

        if (message.seq <= entry.lastSentSeq) {
          continue;
        }

        if (safeSend(entry.socket, serialized)) {
          entry.lastSentSeq = message.seq;
        }
      }
    },

    broadcastChat(message) {
      const room = rooms.get(message.matchId);
      if (!room || room.size === 0) return;

      const event: WsChatMessage = {
        type: 'chat',
        matchId: message.matchId,
        timestamp: new Date().toISOString(),
        message,
      };
      const serialized = JSON.stringify(event);

      for (const entry of Array.from(room)) {
        if (entry.socket.readyState !== WebSocket.OPEN) {
          removeFromRoom(entry);
          continue;
        }
        safeSend(entry.socket, serialized);
      }
    },

    broadcastCommentary(commentary) {
      const room = rooms.get(commentary.matchId);
      if (!room || room.size === 0) return;

      const event: WsCommentaryMessage = {
        type: 'commentary',
        matchId: commentary.matchId,
        seq: commentary.sequenceNumber,
        timestamp: new Date().toISOString(),
        commentary: commentary.text,
      };
      const serialized = JSON.stringify(event);

      for (const entry of Array.from(room)) {
        if (entry.socket.readyState !== WebSocket.OPEN) {
          removeFromRoom(entry);
          continue;
        }
        safeSend(entry.socket, serialized);
      }
    },

    broadcastInningsSummary(summary) {
      const room = rooms.get(summary.matchId);
      if (!room || room.size === 0) return;

      const event: WsInningsSummaryMessage = {
        type: 'innings.summary',
        matchId: summary.matchId,
        cycleNumber: summary.cycleNumber,
        innings: summary.innings,
        timestamp: new Date().toISOString(),
        summary,
      };
      const serialized = JSON.stringify(event);

      for (const entry of Array.from(room)) {
        if (entry.socket.readyState !== WebSocket.OPEN) {
          removeFromRoom(entry);
          continue;
        }
        safeSend(entry.socket, serialized);
      }
    },

    getClientCount(matchId) {
      if (matchId) {
        return rooms.get(matchId)?.size ?? 0;
      }
      let total = 0;
      for (const room of rooms.values()) {
        total += room.size;
      }
      return total;
    },

    async close() {
      clearInterval(heartbeat);
      for (const client of wss.clients) {
        try {
          client.close(1001, 'Server shutting down');
        } catch {
          // Ignore close errors during shutdown
        }
      }
      rooms.clear();
      await new Promise<void>((resolve) => {
        wss.close(() => resolve());
      });
    },
  };
}
