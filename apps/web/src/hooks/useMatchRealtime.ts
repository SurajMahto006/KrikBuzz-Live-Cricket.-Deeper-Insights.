import {
  WsBallMessageSchema,
  WsChatMessageSchema,
  WsCommentaryMessageSchema,
  WsInningsSummaryMessageSchema,
  type ChatMessageDto,
  type InningsSummaryDto,
  type MatchBall,
} from '@krikbuzz/shared';
import { useEffect, useRef, useState } from 'react';
import { buildMatchWebSocketUrl } from '../config/env';

export type WsConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

interface UseMatchRealtimeOptions {
  matchId: string | null;
  initialSince: number;
  onBall: (ball: MatchBall) => void;
  onChat: (message: ChatMessageDto) => void;
  onCommentary: (seq: number, commentary: string) => void;
  onInningsSummary?: (summary: InningsSummaryDto) => void;
}

const MAX_BACKOFF_MS = 15_000;

export function useMatchRealtime({
  matchId,
  initialSince,
  onBall,
  onChat,
  onCommentary,
  onInningsSummary,
}: UseMatchRealtimeOptions): {
  connectionState: WsConnectionState;
  lastError: string | null;
} {
  const [connectionState, setConnectionState] = useState<WsConnectionState>('idle');
  const [lastError, setLastError] = useState<string | null>(null);

  const onBallRef = useRef(onBall);
  const onChatRef = useRef(onChat);
  const onCommentaryRef = useRef(onCommentary);
  const onInningsSummaryRef = useRef(onInningsSummary);
  const lastSeqRef = useRef(initialSince);

  useEffect(() => {
    onBallRef.current = onBall;
    onChatRef.current = onChat;
    onCommentaryRef.current = onCommentary;
    onInningsSummaryRef.current = onInningsSummary;
  });

  useEffect(() => {
    lastSeqRef.current = Math.max(lastSeqRef.current, initialSince);
  }, [initialSince]);

  useEffect(() => {
    if (!matchId) {
      setConnectionState('idle');
      setLastError(null);
      return;
    }

    lastSeqRef.current = initialSince;
    let disposed = false;
    let activeSocket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    function connect(isReconnect: boolean) {
      if (disposed || !matchId) return;

      setConnectionState(isReconnect ? 'reconnecting' : 'connecting');
      const wsUrl = buildMatchWebSocketUrl(matchId, lastSeqRef.current);

      let socket: WebSocket;
      try {
        socket = new WebSocket(wsUrl);
      } catch {
        setConnectionState('disconnected');
        setLastError('Unable to open WebSocket connection.');
        return;
      }

      activeSocket = socket;

      socket.onopen = () => {
        if (disposed) {
          socket.close();
          return;
        }
        attempt = 0;
        setLastError(null);
      };

      socket.onmessage = (event) => {
        if (disposed) return;

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = parsed.type;
        if (type === 'connection.ack') {
          setConnectionState('connected');
          setLastError(null);
          return;
        }

        if (type === 'ball') {
          const validated = WsBallMessageSchema.safeParse(parsed);
          if (validated.success && validated.data.matchId === matchId) {
            if (validated.data.seq > lastSeqRef.current) {
              lastSeqRef.current = validated.data.seq;
            }
            onBallRef.current(validated.data.payload);
          }
          return;
        }

        if (type === 'chat') {
          const validated = WsChatMessageSchema.safeParse(parsed);
          if (validated.success && validated.data.matchId === matchId) {
            onChatRef.current(validated.data.message);
          }
          return;
        }

        if (type === 'commentary') {
          const validated = WsCommentaryMessageSchema.safeParse(parsed);
          if (validated.success && validated.data.matchId === matchId) {
            onCommentaryRef.current(validated.data.seq, validated.data.commentary);
          }
          return;
        }

        if (type === 'innings.summary') {
          const validated = WsInningsSummaryMessageSchema.safeParse(parsed);
          if (validated.success && validated.data.matchId === matchId) {
            onInningsSummaryRef.current?.(validated.data.summary);
          }
          return;
        }

        if (type === 'error') {
          const errPayload = parsed.payload as { message?: string } | undefined;
          setLastError(errPayload?.message ?? 'Realtime stream reported an error.');
        }
      };

      socket.onerror = () => {
        if (disposed) return;
        setLastError('Realtime connection interrupted.');
      };

      socket.onclose = () => {
        if (disposed) return;
        activeSocket = null;
        attempt += 1;
        const delayMs = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** Math.min(attempt - 1, 4));
        setConnectionState('reconnecting');
        reconnectTimer = window.setTimeout(() => connect(true), delayMs);
      };
    }

    connect(false);

    return () => {
      disposed = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (activeSocket) {
        activeSocket.onclose = null;
        activeSocket.onerror = null;
        activeSocket.onmessage = null;
        activeSocket.close();
      }
    };
    // Intentionally reconnect only when matchId changes. initialSince is synced via ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  return { connectionState, lastError };
}
