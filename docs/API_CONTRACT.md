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

## 1. Implemented Endpoints

### `GET /api/health`
- **Auth:** None required.
- **Status:** **Implemented and verified** (Vitest/Supertest + live HTTP probe).
- **Response (`200 OK`):** Exact JSON body:
  ```json
  {"status":"ok"}
  ```

### `POST /api/auth/signup`
- **Auth:** Public. **Must be `/signup`, never `/register`.**
- **Status:** **Implemented and verified** (both unit/route tests and live HTTP check against pooled Neon PostgreSQL `neondb`).
- **Request Body:**
  ```json
  { "email": "fan@example.com", "password": "StrongPassword123", "name": "Fan Name" }
  ```
  - `email`: trimmed, lowercased, valid email (max `254`).
  - `password`: **12–128 characters**, requiring at least one uppercase letter, lowercase letter, number, and special character (shared `SignupPasswordSchema`).
  - `name`: trimmed, `2`–`100` characters.
  - Caller-supplied `role` is ignored; signup **always** assigns `fan`.
- **Response (`201 Created`):** `{ token, user, expiresIn }` — never returns `passwordHash`.

*(Additional implemented endpoints as of `2026-12-27`: `GET /api/auth/me`, `PATCH /api/auth/me`, rate-limited `POST /api/auth/forgot-password` / `POST /api/auth/reset-password` / `POST /api/contact` returning `503 EMAIL_PROVIDER_NOT_CONFIGURED` until email is wired, `GET /api/matches/:id/summaries`, `GET /api/external/matches`, `GET /api/external/matches/:slug`, `GET /api/external/matches/:slug/commentary`, and `GET /api/external/players/:slug`.)*
  ```json
  {
    "token": "<jwt-hs256>",
    "user": {
      "id": "...",
      "name": "Fan Name",
      "email": "fan@example.com",
      "role": "fan",
      "createdAt": "...",
      "updatedAt": "..."
    }
  }
  ```
  Never returns `passwordHash`.
- **Errors:** `400 VALIDATION_ERROR`, `400 INVALID_JSON`, `409 EMAIL_ALREADY_EXISTS`, `500 AUTH_CONFIG_ERROR` (if `JWT_SECRET` missing/invalid).

### `POST /api/auth/login`
- **Auth:** Public.
- **Status:** **Implemented and verified** (both unit/route tests and live HTTP check against pooled Neon PostgreSQL `neondb`).
- **Request Body:**
  ```json
  { "email": "fan@example.com", "password": "StrongPassword123" }
  ```
- **Response (`200 OK`):** Same `{ token, user }` contract as signup (`passwordHash` omitted).
- **Errors:** `400 VALIDATION_ERROR`, `400 INVALID_JSON`, `401 INVALID_CREDENTIALS` (identical message `"Invalid email or password"` whether email exists or not), `500 AUTH_CONFIG_ERROR`.

### Reusable Auth & Role Middleware (Phase 2)
- Implemented in `apps/api/src/middleware/auth.ts`:
  - `authenticate` — validates `Authorization: Bearer <token>` (`HS256`), rejects missing (`401 AUTH_REQUIRED`), malformed (`401 INVALID_AUTH_HEADER`), invalid/unsigned (`401 INVALID_TOKEN`), and expired (`401 TOKEN_EXPIRED`) tokens, and sets `req.user = { id, email, role }`.
  - `requireRole(...roles)` / `requireAdmin` / `requireFanOrAdmin` — returns `401 AUTH_REQUIRED` if unauthenticated and `403 FORBIDDEN` if role is unauthorized.
- No extra protected endpoints are mounted yet.
- **Admin provisioning:** There is **no** public admin signup or role-upgrade endpoint. Provision admins only out-of-band by an operator with direct DB access (see [DATABASE_DESIGN.md](DATABASE_DESIGN.md#3-safe-admin-provisioning)).

### `GET /api/matches`
- **Auth:** Public.
- **Status:** **Implemented and verified** (unit + live Neon PostgreSQL check).
- **Response (`200 OK`):** `{ "matches": [ MatchSummary, ... ] }` (includes `battingTeam`, `bowlingTeam`, `currentInnings`, `runs`, `wickets`, `legalBalls`, `oversDisplay`, `runRate`, `target`, `firstInnings*`, `lastSequenceNumber`, `resultSummary`, `simulatorActive`).

### `GET /api/matches/:id`
- **Auth:** Public.
- **Status:** **Implemented and verified** (returns `200 { "match": MatchSummary }`, `400 INVALID_MATCH_ID`, `404 MATCH_NOT_FOUND`).

### `GET /api/matches/:id/balls?since=<seq>`
- **Auth:** Public.
- **Status:** **Implemented and verified** (unit + live Neon PostgreSQL check).
- **Query Params:** `since` (optional non-negative integer, defaults to `0`).
- **Response (`200 OK`):** `{ "balls": [ MatchBall, ... ] }` containing all persisted balls with `sequenceNumber > since`, ordered ascending.
- **Errors:** `400 INVALID_MATCH_ID`, `400 INVALID_SINCE`, `404 MATCH_NOT_FOUND`.

### `POST /api/matches/:id/simulate`
- **Auth:** Bearer JWT with role **`admin`** (`401 AUTH_REQUIRED` if missing/invalid, `403 FORBIDDEN` for `fan`).
- **Status:** **Implemented and verified** (unit tests + live Neon check; reuses existing `createMatchSimulator` lease/cursor/broadcast architecture).
- **Behavior:** Advances one scripted delivery atomically (ensuring `demo` exists if `:id === "demo"`), broadcasts `type: "ball"` post-commit, and releases its temporary lease immediately.
- **Response (`201 Created`):** `{ "match": MatchSummary, "ball": MatchBall }`.
- **Errors:** `400 INVALID_MATCH_ID`, `401 AUTH_REQUIRED`, `403 FORBIDDEN`, `404 MATCH_NOT_FOUND`, `409 MATCH_FINISHED`, `409 SIMULATOR_BUSY`, `409 SIMULATOR_EXHAUSTED`.

### `POST /api/matches/:id/predictions`
- **Auth:** Bearer JWT with role **`fan` only** (`401 AUTH_REQUIRED` if missing/invalid, `403 FORBIDDEN` for `admin`).
- **Status:** **Implemented and verified** (unit tests + live Neon race & persistence checks).
- **Request Body:**
  ```json
  { "innings": 1, "over": 2, "bucket": "6-10" }
  ```
  - `innings`: `1` or `2`.
  - `over`: **0-indexed** integer (`0 <= over < totalOvers`, matching `Ball.over` — e.g., `0` is the 1st over, `2` is the 3rd over).
  - `bucket`: `"0-5" | "6-10" | "11+"`.
- **Locking & Rules:** Serialized via PostgreSQL `SELECT ... FOR UPDATE` on `matches`. Rejects completed matches, completed innings, duplicates (`@@unique([userId, matchId, innings, over])`), and overs with any persisted delivery (including wides/no-balls).
- **Response (`201 Created`):** `{ "prediction": PredictionDto }` (initially `status: "PENDING"`).
- **Errors:** `400 VALIDATION_ERROR`, `400 INVALID_MATCH_ID`, `400 INVALID_OVER`, `401 AUTH_REQUIRED`, `403 FORBIDDEN`, `404 MATCH_NOT_FOUND`, `409 MATCH_FINISHED`, `409 INNINGS_COMPLETED`, `409 OVER_ALREADY_STARTED`, `409 PREDICTION_ALREADY_EXISTS`.

### `GET /api/matches/:id/leaderboard`
- **Auth:** Public.
- **Status:** **Implemented and verified** (unit tests + live Neon API-restart persistence check).
- **Response (`200 OK`):**
  ```json
  {
    "leaderboard": [
      { "rank": 1, "userId": "...", "displayName": "Rohan", "totalPoints": 10, "correctPredictions": 1, "totalPredictions": 2 }
    ]
  }
  ```
  Never exposes `email` or `passwordHash`.
- **Tie-breaking:** `totalPoints DESC`, `correctPredictions DESC`, `totalPredictions ASC`, `displayName ASC`, `userId ASC`.

### `POST /api/matches/:id/chat`
- **Auth:** Bearer JWT with role **`fan` only** (`401 AUTH_REQUIRED` if missing/invalid, `403 FORBIDDEN` for `admin`).
- **Status:** **Implemented and verified** (unit tests + live Neon persistence & fail-closed checks; live Gemini call pending `GEMINI_API_KEY`).
- **Request Body:** `{ "text": "Great shot!" }` (trimmed, `1–500` chars).
- **Rate Limit:** Maximum **`5` messages per user per `10` seconds** (process-local concurrency-safe sliding window; returns `429 RATE_LIMITED` + `Retry-After` header).
- **Moderation:** Deterministic abuse filter (`422 MESSAGE_REJECTED`) runs first, followed by Gemini REST moderation (`4s` timeout, strict JSON validation, no PII). Fails closed with `503 MODERATION_UNAVAILABLE` if `GEMINI_API_KEY` is missing, times out, errors, or returns malformed JSON. Rejected/failed messages are never persisted or broadcast.
- **Response (`201 Created`):**
  ```json
  {
    "message": {
      "id": "...",
      "matchId": "demo",
      "userId": "...",
      "displayName": "Aarav",
      "text": "Great shot!",
      "createdAt": "..."
    }
  }
  ```
  Never exposes `email`, `passwordHash`, or tokens. Broadcasts `{ "type": "chat", "matchId": "...", "timestamp": "...", "message": { ... } }` over `/ws` strictly after DB commit.
- **Errors:** `400 VALIDATION_ERROR`, `400 INVALID_MATCH_ID`, `401 AUTH_REQUIRED`, `403 FORBIDDEN`, `404 MATCH_NOT_FOUND`, `422 MESSAGE_REJECTED`, `429 RATE_LIMITED`, `503 MODERATION_UNAVAILABLE`.

### `POST /api/matches/:id/ask`
- **Auth:** Public.
- **Status:** **Implemented and verified** (unit tests + live Neon grounded context & missing-key `503` check; live Gemini call pending `GEMINI_API_KEY`).
- **Request Body:** `{ "question": "How many runs has India scored?" }` (trimmed, `3–400` chars).
- **Context & Safety:** Built solely from persisted match summary, DB aggregates (`boundaries4`, `boundaries6`, extras, wickets), last `30` balls, prediction count, and top `10` leaderboard entries. **Never** includes chat messages, emails, password hashes, tokens, or secrets. Treats question and context as untrusted data with immutable grounding/refusal rules.
- **Response (`200 OK`):** `{ "answer": "..." }` (bounded to `600` chars).
- **Errors:** `400 VALIDATION_ERROR`, `400 INVALID_MATCH_ID`, `404 MATCH_NOT_FOUND`, `503 AI_UNAVAILABLE` (missing key, timeout, non-2xx, or malformed model output).

### `GET /api/matches/:id/summaries`
- **Auth:** Public.
- **Status:** **Implemented and verified** (unit tests + live Neon HTTP check; live Gemini narrative generation pending `GEMINI_API_KEY`).
- **Response (`200 OK`):** `{ "summaries": [ InningsSummaryDto, ... ] }` ordered by `innings ASC` (includes backend-computed score/overs/runRate/overBreakdown/totals/matchSituation plus grounded `headline`, `recap`, `scoringPattern`, `keyMoments`, `assessment`).
- **Errors:** `400 INVALID_MATCH_ID`, `404 MATCH_NOT_FOUND`.
- Never exposes API keys, internal prompts, or private user fields.

## 2. Planned Endpoints (Future)

All routes below are **Pending**:

### Identity
| Method & Path | Auth | Notes |
| --- | --- | --- |
| `GET /api/auth/me` | Bearer JWT | Return current authenticated user (`id`, `name`, `email`, `role`). |

### Match Operator Controls
| Method & Path | Auth | Notes |
| --- | --- | --- |
| `POST /api/matches` | `admin` | Create a new match. |
| `PATCH /api/matches/:matchId/status` | `admin` | Transition match status. |
| `POST /api/matches/:matchId/balls` | `admin` | Manually persist a ball event and broadcast over `/ws`. |
| `POST /api/matches/:matchId/simulator/start` | `admin` | Start simulator on demand. |
| `POST /api/matches/:matchId/simulator/stop` | `admin` | Stop simulator on demand. |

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
