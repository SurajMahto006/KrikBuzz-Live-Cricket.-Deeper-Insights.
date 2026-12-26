# REST API Contract

Base URL (local dev): `http://localhost:4000/api` (proxied from `http://localhost:5173/api` by Vite).

All responses use `application/json`. Error responses follow the centralized format from `apps/api/src/middleware/errorHandler.ts`:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable description"
  }
}
```

## 1. Implemented Endpoints (Phase 1)

### `GET /api/health`
- **Auth:** None required.
- **Status:** **Implemented** and verified (Vitest/Supertest + live HTTP probe).
- **Response (`200 OK`):** Exact JSON body:
  ```json
  {"status":"ok"}
  ```

## 2. Planned Endpoints (Phase 2+)

All routes below are **Pending** and specify the target contract to build against.

### Authentication & Identity

| Method & Path | Auth | Request Body (key fields) | Notes |
| --- | --- | --- | --- |
| `POST /api/auth/signup` | Public | `{ name, email, password }` | **Must be `/signup`, never `/register`.** Creates user with default role `fan`, hashed password, returns JWT + safe user profile (no `passwordHash`). |
| `POST /api/auth/login` | Public | `{ email, password }` | Verifies password hash, returns JWT + safe user profile. |
| `GET /api/auth/me` | Bearer JWT | — | Returns current authenticated user (`id`, `name`, `email`, `role`). |

### Matches & Ball Feed

| Method & Path | Auth | Notes |
| --- | --- | --- |
| `GET /api/matches` | Public | List matches with status/format metadata. |
| `GET /api/matches/:matchId` | Public | Match details plus computed scoreboard summary (no mock data). |
| `POST /api/matches` | `admin` | Create a new match. |
| `PATCH /api/matches/:matchId/status` | `admin` | Transition match status. |
| `GET /api/matches/:matchId/balls` | Public | Query `?since=<seq>&limit=<n>`; returns balls ordered by `sequenceNumber ASC` for REST fallback/replay. |
| `POST /api/matches/:matchId/balls` | `admin` | Persist a ball event with next `sequenceNumber` and broadcast over `/ws`. |
| `POST /api/matches/:matchId/simulator/start` | `admin` | Start controlled ball simulator for the match. |
| `POST /api/matches/:matchId/simulator/stop` | `admin` | Stop active match simulator. |

### Predictions & Leaderboard

| Method & Path | Auth | Notes |
| --- | --- | --- |
| `POST /api/matches/:matchId/predictions` | `fan` / `admin` | Submit over-based prediction before the target over begins/locks. |
| `GET /api/matches/:matchId/predictions/me` | `fan` / `admin` | List current user's predictions and settlement status for the match. |
| `GET /api/leaderboard` | Public | Optional `?matchId=<id>`; returns ranked users by settled prediction points. |

### Fan Chat

| Method & Path | Auth | Notes |
| --- | --- | --- |
| `GET /api/matches/:matchId/chat` | Public | Fetch recent allowed chat messages. |
| `POST /api/matches/:matchId/chat` | `fan` / `admin` | Run AI moderation, persist decision, broadcast allowed messages over `/ws`, return moderation status if blocked/flagged. |
| `DELETE /api/matches/:matchId/chat/:messageId` | `admin` | Moderator removal action. |

### AI Endpoints (Gemini)

| Method & Path | Auth | Notes |
| --- | --- | --- |
| `POST /api/matches/:matchId/ask` | `fan` / `admin` | "Ask the Match" grounded Q&A using persisted match state and recent balls. |
| `POST /api/matches/:matchId/commentary/generate` | `admin` | Generate or enrich commentary for a specific ball/over sequence. |

## 3. WebSocket Endpoint

See [WEBSOCKET_CONTRACT.md](WEBSOCKET_CONTRACT.md) and [REALTIME_DESIGN.md](REALTIME_DESIGN.md) for the exact `/ws?matchId=<id>&since=<seq>` contract.
