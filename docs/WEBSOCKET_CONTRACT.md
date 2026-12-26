# WebSocket Contract

## Required Endpoint

```text
ws://<host>:<port>/ws?matchId=<id>&since=<seq>
```

Krikbuzz Live uses the native **`ws`** library attached directly to the Node.js `http.Server`. It intentionally does **not** use Socket.IO on `/ws`, because the India AI Open evaluator expects standard RFC 6455 WebSocket connections exchanging JSON text frames.

## Query Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| `matchId` | string (optional in Phase 1) | Identifier of the match stream to subscribe to. |
| `since` | non-negative integer (optional) | Last ball `sequenceNumber` received by the client; used in Phase 2+ to replay missed events from PostgreSQL. |

## Message Envelope

All JSON messages follow the shared `WsMessageEnvelope` type in `packages/shared/src/domain.ts`:

```json
{
  "type": "connection.ack",
  "matchId": "match-1",
  "seq": 12,
  "timestamp": "2026-12-26T14:15:00.000Z",
  "payload": {
    "status": "connected",
    "since": 12
  }
}
```

## Phase 1 Scope

Phase 1 only attaches the `/ws` endpoint, parses `matchId` and `since`, and sends `connection.ack`. Match-scoped rooms, ordered ball broadcasting, reconnect replay from PostgreSQL, and fan chat messages will be implemented in later phases.
