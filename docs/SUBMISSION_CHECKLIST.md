# Submission Checklist — Krikbuzz Live (India AI Open Round 2)

Last audited: `2026-12-27` (Final GitHub & Deployment Readiness)

> **Overall Submission Readiness:** Ready to commit and push for submission. Frontend (`apps/web`) is configured for Vercel ([vercel.json](../vercel.json)), backend (`apps/api`) is ready for a persistent Node.js host (Railway / Render) with Neon PostgreSQL (`7` migrations applied), and automated unit, integration, and Playwright responsive/E2E suites pass. See Section 2 for intentionally unconfigured optional providers.

## 1. Challenge Requirement Mapping

| Requirement | Implementation | Status | Evidence |
| --- | --- | --- | --- |
| `GET /api/health` → `200 {"status":"ok"}` | `apps/api/src/routes/health.routes.ts` | **Verified** | `health.test.ts` + live HTTP + Vite proxy smoke |
| `POST /api/auth/signup` (not `/register`) | `apps/api/src/routes/auth.routes.ts` | **Verified** | `auth.test.ts` (13/13) + live Neon round-trip |
| `POST /api/auth/login` | `apps/api/src/routes/auth.routes.ts` | **Verified** | `auth.test.ts` + live Neon round-trip |
| Roles strictly `fan` and `admin` | `schema.prisma`, `@krikbuzz/shared`, RBAC middleware | **Verified** | Neon migration `20261226144951_init`, `Role` enum `["fan","admin"]` |
| Native WS `/ws?matchId=<id>&since=<seq>` | `apps/api/src/ws/server.ts` (`ws`, no Socket.IO) | **Verified** | `match-realtime.test.ts` + `phase3-closeout.test.ts` + live Neon replay |
| 50-client WS fan-out & `<1s` latency | `apps/api/src/ws/server.ts` | **Verified (loopback only)** | `50` clients, `250` samples, max **`23.482 ms`** on `127.0.0.1` (WAN RTT unverified) |
| Live match engine & `demo` simulator | `scoring.ts`, `match.repository.ts`, `simulator.service.ts` | **Verified** | 67/67 deliveries (innings 1 → break → innings 2 → `COMPLETED`), lease lock, restart cursor, Neon checks |
| `GET /api/matches` | `match.routes.ts` | **Verified** | Unit + live Neon HTTP check |
| `GET /api/matches/:id/balls?since=<seq>` → `{ balls }` | `match.routes.ts` | **Verified** | Unit + live Neon HTTP check |
| `POST /api/matches/:id/simulate` (`admin` only) | `match.routes.ts` | **Verified** | `phase3-closeout.test.ts` + live Neon `401`/`403`/`201` check |
| `POST /api/matches/:id/predictions` (`fan`, locked on over start) | `prediction.repository.ts` (`FOR UPDATE` + `Ball` check) | **Verified** | `predictions.test.ts` (6/6) + live Neon race & restart persistence |
| `GET /api/matches/:id/leaderboard` | `prediction.repository.ts` | **Verified** | `predictions.test.ts` + live Neon restart persistence |
| `POST /api/matches/:id/chat` (`fan`, `5 / 10s`, WS `type: "chat"`) | `chat.service.ts`, `rate-limiter.ts`, `ws/server.ts` | **Verified** | Rate limit (`5/10s` concurrent), `422` rule & Gemini harassment block, `201` Gemini allow + Neon persist (`moderationSource=gemini`) + WS `type: "chat"`, transient `503` fail-closed |
| AI ball commentary (async, persisted, WS `type: "commentary"`) | `commentary.service.ts`, `commentary.repository.ts` | **Verified** | Live Gemini commentary persisted in Neon and broadcast asynchronously `+2640.6 ms` after `ball` WS frame |
| `POST /api/matches/:id/ask` (grounded, injection-safe) | `ask.service.ts`, `ask.controller.ts` | **Verified** | Live Gemini answered known fact (`14/0`), refused unknown toss/umpire, resisted prompt injection (`999`/`JWT_SECRET` not leaked) |
| Automated AI Innings Recap (`GET /api/matches/:id/summaries`, WS `innings.summary`) | `innings-stats.ts`, `innings-summary.service.ts`, `MatchAnalystPanel.tsx` | **Verified** | Live Gemini recap (`14/0`, `1.0 ov`, `RR 14`, target `15`, valid `seq: 3, 6`), unique count `1`, WS `innings.summary` & `GET /summaries` verified |
| Responsive dark-navy/green React UI | `apps/web/src/pages/MatchCentrePage.tsx` + components | **Implemented / Partially Verified** | `typecheck`, `lint`, `build:web`, `8/8` tests, Vite proxy smoke passed; visual desktop/mobile browser check **Unverified** |

## 2. Security & Configuration Audit Summary

- **`.gitignore`:** Verified `.env`, `.env.local`, `apps/api/.env`, and `apps/web/.env` are ignored.
- **Secret scan:** Passed across source, docs, SQL migrations, `.prisma`, and `.example` (`NO_SECRET_PATTERNS_FOUND`).
- **Frontend env exposure:** Only `VITE_API_URL` and `VITE_WS_URL` read in `apps/web/src/config/env.ts`; zero backend secrets or hardcoded `localhost` URLs in `apps/web/src/`.
- **CORS:** `apps/api/src/app.ts` validates comma-separated `FRONTEND_URL` origins (trailing slashes normalized) with `credentials: true` — no wildcard `*`. Set to `https://krikbuzz-live-cricket-deeper-insigh.vercel.app` (plus preview/local URLs if needed).
- **Known limitations:**
  - Email delivery (`forgot-password`, `reset-password`, `contact`) returns honest `503 EMAIL_PROVIDER_NOT_CONFIGURED` until an email provider is configured.
  - Persistent avatar object storage is not configured; initials avatars are shown.
  - SportScore free tier returns today's schedule only, numeric over breakdowns without text ball-by-ball commentary, and player bios without full career averages/economy.
  - No `GET /api/matches/:id/chat` history endpoint (chat shows messages received live in the active WS session).
  - Rate limiters, SportScore caches, external AI commentary cache, and commentary `inFlightBallIds` dedup are process-local (single-instance deployment).
  - `npm audit` findings noted earlier remain unforced (no blind major upgrades).

## 3. Production Deployment Requirements

1. **Database:** Neon PostgreSQL with pooled `DATABASE_URL` (`sslmode=require&pgbouncer=true`) and direct `DIRECT_URL` (`sslmode=require`). Apply migrations with `npm run prisma:migrate:deploy`.
2. **Backend (`apps/api` on Render, Node.js `22 LTS`):**
   - Root Directory: `.`
   - Build Command: `npm install --include=dev && npm run build:shared && npm run build:api` (`build:api` runs `prisma generate` before `tsc`).
   - Start Command: `npm run prisma:migrate:deploy && npm run start --workspace=@krikbuzz/api`
   - Env vars: `NODE_ENV=production`, `PORT`, `FRONTEND_URL`, `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` (`>= 32` random chars), `JWT_EXPIRES_IN=1h`, `BCRYPT_ROUNDS=12`, `SIMULATOR_ENABLED=true`, `SIMULATOR_INTERVAL_MS=2500`, `GEMINI_API_KEY`.
3. **Frontend (`apps/web` on Vercel):**
   - Live URL: `https://krikbuzz-live-cricket-deeper-insigh.vercel.app/`
   - Configured via root [vercel.json](../vercel.json): `Root Directory: .`, `Build Command: npm run build:shared && npm run build:web`, `Output Directory: apps/web/dist`.
   - Env vars: `VITE_API_URL=https://<render-service>.onrender.com`, optional `VITE_WS_URL=wss://<render-service>.onrender.com`.
4. **Admin account:** Provision out-of-band via operator SQL update after signing up normally (see [DATABASE_DESIGN.md](DATABASE_DESIGN.md#3-safe-admin-provisioning)). Never hardcode credentials.

## 4. Final Evaluator Walkthrough Sequence

1. **Health check:** `GET /api/health` → confirm HTTP `200` and exact body `{"status":"ok"}`.
2. **Match & replay APIs:** `GET /api/matches` (confirm `demo`), `GET /api/matches/demo/balls?since=0` (confirm ascending `sequenceNumber`).
3. **Auth:** Sign up a fan (`POST /api/auth/signup`), verify `role: "fan"` and no `passwordHash`; log in (`POST /api/auth/login`); confirm `/api/auth/register` returns `404`.
4. **Realtime WebSocket:** Connect a standard `ws` client to `ws://<host>/ws?matchId=demo&since=0`; verify `connection.ack`, live `type: "ball"` frames (`seq` increasing), disconnect, reconnect with `since=<lastSeq>`, and verify zero gaps/duplicates.
5. **Admin simulate:** Log in as operator-promoted `admin` → click **Simulate Next Ball** (or `POST /api/matches/demo/simulate`); confirm `401` unauth / `403` fan / `201` admin.
6. **Predictions & leaderboard:** As `fan`, submit a prediction for an unstarted over (`0-5`, `6-10`, or `11+`), verify duplicate & started-over rejection (`409`), wait for the 6th legal ball of that over, and verify `GET /api/matches/demo/leaderboard` updates.
7. **Fan chat & moderation:** As `fan`, send a clean message (verify `201` + WS `type: "chat"` when `GEMINI_API_KEY` is configured), send an abusive message (verify `422` and absent from DB/WS), send 6 rapid messages within 10s (verify 6th returns `429`).
8. **AI commentary & Ask the Match:** Verify async `type: "commentary"` arrives after `type: "ball"` without blocking scoring; ask a factual question and an unknown question via `POST /api/matches/demo/ask` (verify grounded answer + honest refusal when data is missing).
9. **Responsive UI review:** Inspect `http://localhost:5173` on both desktop (`>=1024px`) and mobile (`~390px`).
