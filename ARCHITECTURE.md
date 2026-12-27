# Krikbuzz Live — Architecture

End-to-end architecture overview for **Krikbuzz Live** (`India AI Open Round 2`).

## 1. System Overview

```mermaid
flowchart LR
  Web["React + Vite + Tailwind\n(apps/web)"]
  Shared["@krikbuzz/shared\n(Zod & TS Contracts)"]
  Api["Express 5 REST API\n(apps/api)"]
  Ws["Native ws Hub\n(/ws?matchId&since)"]
  Sim["Demo Simulator\n(DB-leased timer)"]
  Db[("Neon PostgreSQL\n(Prisma ORM 6)")]
  Gemini["Gemini REST API\n(gemini-2.5-flash)"]
  SportScore["SportScore API\n(Live fixtures & cards)"]

  Web -->|REST + Bearer JWT| Api
  Web -->|RFC 6455 JSON| Ws
  Web -.-> Shared
  Api -.-> Shared
  Api --> Db
  Ws -->|Replay query| Db
  Sim -->|recordBallAtomic| Db
  Sim -->|Post-commit broadcast| Ws
  Api -->|Moderation / Ask / Insights| Gemini
  Ws -->|Async commentary & recaps| Gemini
  Api -->|Cached read-only fetch| SportScore
```

### Monorepo Layout (npm Workspaces)
- **`packages/shared`** — Single source of truth for Zod validation schemas and TypeScript DTOs (`health`, `domain`, `auth`, `match`, `prediction`, `chat`, `ai`, `summary`, `external-match`).
- **`apps/api`** — Layered Express application (`routes/` → `controllers/` → `services/` → `repositories/`), Prisma schema & 7 migrations (`apps/api/prisma/`), native `ws` hub, continuous `demo` simulator, SportScore proxy/cache, and centralized `AppError` / `errorHandler`.
- **`apps/web`** — React 19, Vite 6, Tailwind CSS v4 **Stitch Broadcast light** match centre (`LiveCricketView` default homepage, separate `MatchCentre` simulation, `ProfilePage`, `MatchSearchView`, `PlayerProfileModal`, `MatchWinnerModal`, `Footer`, Help/FAQs/About/Contact/Legal pages, and bundled KrikBuzz PNG logos/favicons).

## 2. Authentication & Authorization

- **Roles:** Strictly `fan` and `admin` across PostgreSQL `Role` enum, `@krikbuzz/shared`, JWT claims, and Express RBAC middleware.
- **Signup & Login:** `POST /api/auth/signup` normalizes email (`trim().toLowerCase()`), hashes passwords with `bcryptjs` (`BCRYPT_ROUNDS`, default `12`), forces `role = 'fan'`, and maps duplicate emails (`P2002`) to `409`. `POST /api/auth/login` runs a cached dummy bcrypt comparison when emails don't exist and returns identical `401 INVALID_CREDENTIALS` responses.
- **Tokens:** `jsonwebtoken` pinned to `HS256` on both sign and verify (`alg: none` rejected), `JWT_EXPIRES_IN` validated (`1h` default), `JWT_SECRET` required to be `>= 32` chars in `production`, and fails closed if missing.
- **Middleware:** `authenticate` validates `Bearer <token>` and populates `req.user`; `requireRole('fan')` guards predictions and chat; `requireAdmin` guards `POST /api/matches/:id/simulate`.
- **Admin provisioning:** Out-of-band operator access only (see [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md#3-safe-admin-provisioning)). No public admin registration exists.

## 3. Live Ball Processing, Simulator & Native WebSocket

- **Atomic writes:** `match.repository.ts` executes `SELECT "id" FROM "matches" WHERE "id" = $1 FOR UPDATE` inside `prisma.$transaction`, computes the next strictly increasing `sequenceNumber`, validates cricket rules (`scoring.ts`: legal vs illegal wides/no-balls, byes, leg-byes, boundaries, wickets, innings break, completion), inserts the `Ball` row, updates `Match` state, and **only broadcasts after commit**.
- **Database uniqueness:** `@@unique([matchId, sequenceNumber])` prevents duplicates and supports deterministic replay queries.
- **Simulator:** `simulator.service.ts` runs outside HTTP handlers (`2500ms` default interval for `demo`, 5 overs/side, `67` scripted deliveries). Uses a persistent `simulatorCursor` (prevents duplicates across restarts) and DB lease (`simulatorLeaseOwner` / `simulatorLeaseUntil`) to prevent concurrent instances. `POST /api/matches/:id/simulate` reuses the exact same simulator runner and releases its temporary lease before returning.
- **Native WebSocket (`/ws?matchId=<id>&since=<seq>`):** Uses `ws` directly (never Socket.IO). Match-scoped rooms deliver `connection.ack`, `ball`, `chat`, `commentary`, and `error` frames. To guarantee race-free replay/live handoff, sockets are registered with `replaying = true` and `liveBuffer = []` **before** awaiting PostgreSQL replay; buffered live frames are merged by `seq`, sorted ascending, emitted strictly for `seq > lastSentSeq`, then switched to live fan-out. Per-socket send errors are isolated; `30s` ping/pong heartbeat and graceful `1001` shutdown clean up sockets.

## 4. Prediction Scoring & Leaderboard

- **Submission & locking:** `POST /api/matches/:id/predictions` (`fan` only) accepts `{ innings, over, bucket }` (`over` is 0-indexed matching `Ball.over`; buckets `0-5`, `6-10`, `11+`). Acquires the **same** `FOR UPDATE` row lock on `matches` as `recordBallAtomic`, checking persisted `Ball` rows so even a wide/no-ball first delivery immediately locks the over. `@@unique([userId, matchId, innings, over])` blocks duplicates.
- **Settlement:** Inside `recordBallAtomic`, strictly when `ball.isLegal && ball.totalLegalBalls % 6 === 0`, pending predictions for that completed over are scored exactly once (`updateMany` guarded by `status: 'PENDING'`): exact bucket = `10 pts`, adjacent = `3 pts`, miss = `0 pts`. Incomplete overs are not scored.
- **Leaderboard:** `GET /api/matches/:id/leaderboard` aggregates persisted predictions with `User.name` only (no email/hashes) using deterministic tie-breaking: `totalPoints DESC`, `correctPredictions DESC`, `totalPredictions ASC`, `displayName ASC`, `userId ASC`.

## 5. Chat Moderation & Rate Limiting

- `POST /api/matches/:id/chat` (`fan` only, `1–500` chars) runs: match existence check → synchronous process-local sliding-window rate limit (`5` msgs / `10s` per `userId`, returns `429` + `Retry-After`) → deterministic abuse pre-screen (`422`) → Gemini REST moderation (`4s` timeout, `128` output tokens, strict Zod check, zero PII; fails closed with `503` on missing key/timeout/error/malformed JSON) → PostgreSQL insert → post-commit WS `type: "chat"` broadcast strictly to `rooms.get(matchId)`.
- Rejected or failed messages are never persisted or broadcast.

## 6. AI Ball Commentary & Ask the Match

- **Commentary:** Triggered fire-and-forget from `server.ts` after `wsHub.broadcastBall(ball)` so scoring, simulator ticks, and live ball frames are never blocked. Uses `inFlightBallIds` dedup plus unique `ball_id` and `(match_id, sequence_number)` DB constraints. Persists `BallCommentary` before broadcasting `{ type: "commentary", matchId, seq, timestamp, commentary }`. Skips silently on failure (no fake fallback commentary).
- **Ask the Match:** `POST /api/matches/:id/ask` builds a bounded authoritative context (match summary, DB aggregates, last `30` balls, prediction count, top `10` leaderboard entries — **never** chat messages or PII), isolates the question as untrusted JSON data with immutable grounding/refusal rules, and returns `503 AI_UNAVAILABLE` if Gemini cannot answer safely.
- See [docs/AI_USAGE.md](docs/AI_USAGE.md) for full details.

## 7. Frontend Architecture (`apps/web`)

- Uses env-driven API and WS origins (`VITE_API_URL`, `VITE_WS_URL`, or same-origin Vite proxy `/api` and `/ws` — no hardcoded `localhost` URLs in `src/`).
- `useMatchRealtime` keeps one StrictMode-safe WebSocket per `matchId`, reconnects with exponential backoff (`1s → 15s`) passing `since=<lastSeq>`, and deduplicates `ball`, `chat`, and `commentary` events via pure helpers in `src/utils/match-state.ts`.
- Admin-only simulation controls are gated by server-issued `user.role === 'admin'` (and strictly enforced server-side).
- Responsive broadcast layout: 12-column desktop grid with sticky engagement sidebar; 5-tab mobile navigation (`Feed`, `Chat`, `Predict`, `Board`, `Ask`).

## 8. Security & Configuration Notes

- Secrets live only in gitignored `.env` files (`apps/api/.env`). `GEMINI_API_KEY` is never sent to `apps/web`, never logged, and always passed via `x-goog-api-key` header.
- Express disables `x-powered-by`, enforces `1mb` JSON body limit, restricts CORS to comma-separated normalized `FRONTEND_URL` origins (no wildcard `*` with credentials), and hides stack traces/internal errors in `production`.
- Rate limiting and `inFlightBallIds` commentary dedup are process-local (suited for single-instance deployment without Redis).
- **Split deployment:** `apps/web` deploys as a static Vite SPA on Vercel ([vercel.json](vercel.json)); `apps/api` requires an always-on Node.js host (Railway / Render / Fly.io) because persistent `/ws` sockets and the continuous `demo` simulator cannot run in stateless Vercel serverless functions.
