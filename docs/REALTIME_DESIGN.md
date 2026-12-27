# Realtime Design — Native WebSocket & Reconnect Replay

This document extends [WEBSOCKET_CONTRACT.md](WEBSOCKET_CONTRACT.md) with the implemented Phase 3 runtime architecture for live broadcasts, race-free reconnect replay, and planned future events.

## 1. Current Status

- **Implemented & Verified:** Native `ws` hub at `/ws?matchId=<id>&since=<seq>` in [apps/api/src/ws/server.ts](../apps/api/src/ws/server.ts):
  - Validates `matchId` (required alphanumeric/hyphen/underscore, `1–64` chars) and `since` (optional non-negative integer). Rejects invalid params with structured `error` frame and close code `1008`.
  - Match-scoped rooms (`Map<string, Set<ClientEntry>>`).
  - Emits `connection.ack` immediately on valid connection.
  - Broadcasts live balls after DB commit with exact envelope `{ type: "ball", matchId, seq, timestamp, payload }`.
  - Replays persisted balls with `sequenceNumber > since` ordered ascending using the same `type: "ball"` envelope.
  - Race-free replay/live handoff buffer prevents gaps, duplicates, and reordering during async replay queries.
  - Per-socket error isolation (`safeSend`) so one broken client never blocks broadcasts to healthy clients.
  - Malformed client JSON produces structured `error` frame without disconnecting healthy clients.
  - Periodic ping/pong heartbeat (`30s`) and graceful shutdown (`1001`).
- **Pending:** `match.status` notifications, `prediction.settled` events, and `chat.message` broadcasts (Phase 4+).

## 2. Replay / Live Handoff Protocol

1. On connection, register `ClientEntry` in `rooms.get(matchId)` with `replaying = true` (when `since` is provided) and `liveBuffer = []` **before** any `await`.
2. Emit `connection.ack` immediately.
3. While `getBallsSince(matchId, since)` executes against PostgreSQL, any live ball broadcast for `matchId` is appended to `entry.liveBuffer`.
4. When the query resolves, merge persisted replay balls and `liveBuffer` into a `Map<number, WsBallMessage>` keyed by `seq`, sort keys strictly ascending, emit every message with `seq > entry.lastSentSeq`, update `lastSentSeq`, clear `liveBuffer`, and set `replaying = false`.

## 3. Event Types

| Event `type` | Direction | Status |
| --- | --- | --- |
| `connection.ack` | Server → Client | **Implemented & Verified** |
| `ball` | Server → Client | **Implemented & Verified** (both live and replayed, strictly increasing `seq`) |
| `error` | Server → Client | **Implemented & Verified** (validation, malformed JSON, replay errors) |
| `chat` | Server → Client | **Implemented & Verified** (match-scoped, emitted post-commit with `{ type: "chat", matchId, timestamp, message }`) |
| `commentary` | Server → Client | **Implemented & Verified** (match-scoped, emitted asynchronously post-commit with `{ type: "commentary", matchId, seq, timestamp, commentary }`) |
| `innings.summary` | Server → Client | **Implemented & Verified** (match-scoped, emitted asynchronously post-commit with `{ type: "innings.summary", matchId, innings, timestamp, summary }`) |
| `match.status` | Server → Client | **Pending** |
| `prediction.settled` | Server → Client | **Pending** |
