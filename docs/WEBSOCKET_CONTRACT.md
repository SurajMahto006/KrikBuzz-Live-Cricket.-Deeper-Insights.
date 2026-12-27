# WebSocket Contract

## Required Endpoint

```text
wss://<api-host>/ws?matchId=<id>&since=<seq>
```

KrikBuzz uses the native **`ws`** library attached directly to the Node.js `http.Server`. It intentionally does **not** use Socket.IO on `/ws`, because standard RFC 6455 WebSocket clients exchange plain JSON text frames directly.

## Query Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| `matchId` | string (required) | Alphanumeric, hyphen, or underscore (`1–64` chars). Match stream to subscribe to. |
| `since` | non-negative integer (optional) | Last ball `sequenceNumber` received; triggers ordered PostgreSQL replay (`sequenceNumber > since`) with gap-free live handoff. |

## Event Types

All messages are UTF-8 JSON text frames emitted by `apps/api/src/ws/server.ts`:

| Event `type` | Purpose | Key Fields |
| --- | --- | --- |
| `connection.ack` | Sent immediately after connection validation | `type`, `matchId`, `seq`, `timestamp`, `payload: { status: "connected", since }` |
| `ball` | Persisted delivery (replay or live) | `type`, `matchId`, `seq`, `timestamp`, `payload: MatchBall` |
| `chat` | Post-commit moderated fan chat message | `type`, `matchId`, `timestamp`, `message: ChatMessageDto` |
| `commentary` | Async persisted AI commentary for a ball | `type`, `matchId`, `seq`, `timestamp`, `commentary: string` |
| `innings.summary` | Persisted AI Match Analyst innings recap | `type`, `matchId`, `cycleNumber`, `innings`, `timestamp`, `summary: InningsSummaryDto` |
| `error` | Validation, malformed JSON, or replay failure | `type`, `matchId?`, `timestamp`, `payload: { code, message }` |

## Connection Ack Example

```json
{
  "type": "connection.ack",
  "matchId": "demo",
  "seq": 12,
  "timestamp": "2026-12-27T12:00:00.000Z",
  "payload": {
    "status": "connected",
    "since": 12
  }
}
```

## Replay & Live Handoff Guarantee

1. Client is registered in the match room with `replaying = true` and `liveBuffer = []` **before** awaiting `getBallsSince(matchId, since)`.
2. Any live `ball` events arriving during the async replay query are buffered in `liveBuffer`.
3. Replay results and buffered frames are merged by `seq`, sorted ascending, and emitted strictly for `seq > lastSentSeq` before flipping `replaying = false`.
4. Match rooms isolate broadcasts per `matchId`, send errors are isolated per socket, and a `30s` ping/pong heartbeat removes stale connections.
