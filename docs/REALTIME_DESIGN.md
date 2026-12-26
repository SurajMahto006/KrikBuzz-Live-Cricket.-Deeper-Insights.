# Realtime Design — Native WebSocket & Reconnect Replay

This document extends [WEBSOCKET_CONTRACT.md](WEBSOCKET_CONTRACT.md) with the planned runtime architecture for live broadcasts, reconnect replay, and fan chat.

## 1. Current Status

- **Implemented:** Native `ws` server mounted on Express's `http.Server` at `/ws` in [apps/api/src/ws/server.ts](../apps/api/src/ws/server.ts). Parses `matchId` and `since` query params and emits a `connection.ack` JSON envelope. Verified in unit tests and live smoke test.
- **Pending:** Match-scoped subscription rooms, PostgreSQL-backed replay when `since` is supplied, live ball broadcasting, heartbeat/stale-socket eviction, prediction settlement events, and chat broadcast.

## 2. Why Native `ws` (Not Socket.IO)

The evaluator connects using a standard WebSocket client to `/ws?matchId=<id>&since=<seq>` and expects JSON text frames. Socket.IO uses Engine.IO framing and is not wire-compatible with raw WebSocket clients. See [ARCHITECTURE.md](../ARCHITECTURE.md#3-native-websocket-choice-ws-vs-socketio).

## 3. Planned Connection & Replay Flow (Phase 2+)

1. Client connects to `ws://<host>:<port>/ws?matchId=<id>&since=<seq>`.
2. Server validates `matchId` (exists or valid format) and `since` (non-negative integer, defaulting to `null` when omitted).
3. Server registers socket in `matchRooms.get(matchId)` and sends `connection.ack`.
4. **If `since` is provided:** Server queries PostgreSQL:
   - `balls` where `match_id = matchId AND sequence_number > since`, ordered by `sequence_number ASC`.
   - Streams each missed ball in order as a `ball.replayed` (or `ball.created` with `replayed: true`) envelope carrying `seq = ball.sequenceNumber`.
5. **Preventing gaps/duplicates during replay:** Track live balls emitted while the async replay query is running, buffer them per socket until replay finishes, deduplicate by `sequenceNumber`, then flush in ascending order before switching socket to direct live fan-out.
6. Client updates its `lastSeq` cursor after processing each ball frame and reconnects with exponential backoff passing `?matchId=<id>&since=<lastSeq>`.

## 4. Planned Event Types

| Event `type` | Direction | Description |
| --- | --- | --- |
| `connection.ack` | Server → Client | **Implemented.** Confirms `/ws` connection with echoed `matchId` and `seq`. |
| `ball.created` | Server → Client | **Pending.** Live delivery persisted with `sequenceNumber`. |
| `ball.replayed` | Server → Client | **Pending.** Missed delivery replayed on reconnect (`seq > since`). |
| `match.status` | Server → Client | **Pending.** Lifecycle changes (`LIVE`, `INNINGS_BREAK`, `COMPLETED`). |
| `prediction.settled` | Server → Client | **Pending.** Notification when an over finishes and leaderboard updates. |
| `chat.message` | Server → Client | **Pending.** Moderation-approved fan chat message for the match. |
| `error` | Server → Client | **Pending.** Structured protocol/validation error without closing healthy connections unnecessarily. |

## 5. Heartbeat & Graceful Shutdown

- **Implemented:** On `SIGINT`/`SIGTERM`, `apps/api/src/server.ts` sends close code `1001` to connected clients, closes `wss`, closes HTTP server, and disconnects Prisma.
- **Pending:** Periodic ping/pong heartbeat interval to terminate zombie connections.
