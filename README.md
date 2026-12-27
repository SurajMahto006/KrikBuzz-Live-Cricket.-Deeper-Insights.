<p align="center">
  <img src="apps/web/src/assets/krikbuzz-logo-horizontal.png" alt="KrikBuzz — Live Cricket. Deeper Insights." width="320" />
</p>

<h1 align="center">KrikBuzz — Live Cricket. Deeper Insights.</h1>

<p align="center">
  A production-style real-time cricket match centre featuring live <strong>SportScore</strong> fixtures &amp; scorecards, grounded <strong>Google Gemini</strong> AI match intelligence, native <strong>RFC 6455 WebSocket</strong> replay, over predictions, leaderboard, and moderated fan chat. Built for the <strong>India AI Open Round 2</strong> challenge.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white" alt="Express 5" />
  <img src="https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white" alt="Neon PostgreSQL" />
  <img src="https://img.shields.io/badge/Prisma-6.19-2D3748?logo=prisma&logoColor=white" alt="Prisma 6.19" />
  <img src="https://img.shields.io/badge/WebSocket-RFC_6455_ws-047857" alt="Native WebSocket" />
  <img src="https://img.shields.io/badge/Gemini-2.5_Flash-C2410C?logo=googlegemini&logoColor=white" alt="Google Gemini" />
</p>

---

## Introduction

**KrikBuzz** separates genuine live cricket coverage from interactive match simulation so fans always know what they are viewing:

1. **Live Cricket (`/` — Default Homepage):** Live fixtures, innings scores, numeric over-by-over breakdowns, scorecards, available player profiles, and concise scorecard-based AI match insights powered by **SportScore** and **Google Gemini**.
2. **Match Centre (`/match-centre` — `Simulation`):** An interactive simulated cricket match environment (`demo`, cycling continuously every `2.5s`) demonstrating native WebSocket ball streaming, race-free reconnect replay, over predictions, leaderboard rankings, moderated fan chat, AI ball commentary, Ask the Match, and automated **AI Match Analyst** innings recaps.

**Repository:** <https://github.com/SurajMahto006/KrikBuzz-Live-Cricket.-Deeper-Insights.>

---

## Key Features

- **Live Cricket Homepage:** Prioritizes live matches, caps sections at **5 matches** with `See more live matches` / `Show fewer`, groups `Live` / `Upcoming` / `Completed`, preserves selections across refreshes, and displays friendly unavailable/stale states without ever falling back to simulated data.
- **SportScore Data & Attribution:** Server-side cached read-only integration (`60s` list TTL, `40s` detail TTL, `10m` player TTL) with strict Zod normalization and visible **Powered by SportScore** links to <https://sportscore.com/>.
- **Match Search & Player Profiles:** Header search modal and **Previous Matches** page (`/previous-matches`) supporting team, tournament, status, and date-range filters. Named scorecard batters/bowlers open a profile modal backed by `GET /api/external/players/:slug`.
- **Match-Winning Celebration:** Reduced-motion-safe official result popup triggered once per completed match per session (never during live play or innings breaks).
- **Interactive Match Centre (`Simulation`):**
  - Native WebSocket (`/ws?matchId=<id>&since=<seq>`) with atomic PostgreSQL persistence (`SELECT ... FOR UPDATE`) and gap-free replay/live handoff.
  - Continuous DB-leased `demo` simulator preserving monotonically increasing `sequenceNumber` across `cycleNumber` resets (zero historical rows deleted).
  - Fan-only over predictions (`0-5`, `6-10`, `11+`), locked atomically on the first delivery of an over; scored once on 6-legal-ball completion (`10` exact / `3` adjacent / `0` miss); deterministic leaderboard tie-breaking.
  - AI-moderated fan chat (`5 messages / 10s` per-user rate limit, `422` abuse block, fail-closed `503` when moderation is unavailable).
  - Asynchronous AI ball commentary, grounded `POST /api/matches/:id/ask`, and **AI Match Analyst** innings recaps (`GET /api/matches/:id/summaries` + WS `innings.summary`).
- **Authentication & Accounts:**
  - `POST /api/auth/signup` (always creates `fan`, **12+ character** strong password policy with live checklist and visibility toggles) and `POST /api/auth/login` with real **Keep me signed in (30 days)** expiry (`localStorage` vs `sessionStorage`).
  - Account menu with initials avatar, dedicated `/profile` page (`GET/PATCH /api/auth/me`), and server-enforced `fan` / `admin` RBAC.
  - Rate-limited `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, and `POST /api/contact` endpoints (return honest `503 EMAIL_PROVIDER_NOT_CONFIGURED` until an email provider is connected).
- **Complete Navigation & Support Pages:** Broadcast header, 4-column footer (`Explore`, `Company`, `Support`, `Legal`), Help Centre, FAQs, About Us, Contact Us, Privacy Policy, and Terms of Service.

---

## Screenshots

| Desktop — Live Cricket & Footer | Match Centre (Simulation) |
| :---: | :---: |
| ![KrikBuzz Desktop Live Cricket](docs/screenshots/desktop-live-cricket.png) | ![KrikBuzz Match Centre](docs/screenshots/desktop-match-centre.png) |

| Mobile (390px) | Winner Celebration |
| :---: | :---: |
| ![KrikBuzz Mobile Live Cricket](docs/screenshots/mobile-live-cricket.png) | ![KrikBuzz Winner Celebration](docs/screenshots/winner-celebration.png) |

*Screenshots captured with Playwright Chromium from the built application using mocked external SportScore/AI payloads and isolated local test fixtures.*

---

## Technology Stack

- **Monorepo:** npm workspaces (`packages/shared`, `apps/api`, `apps/web`)
- **Frontend:** React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, `lucide-react`
- **Backend:** Node.js (`>= 20`), Express 5, TypeScript 5.8, native `ws` WebSocket server
- **Database:** PostgreSQL (Neon — pooled runtime + direct migration URLs), Prisma ORM `6.19.3`
- **Validation & Security:** Zod, `bcryptjs`, `jsonwebtoken` (`HS256`), origin-allowlist CORS, sliding-window rate limiters
- **AI & Cricket Data:** Google Gemini REST API (`gemini-2.5-flash` via native `fetch`), SportScore public cricket API
- **Testing:** Vitest, Supertest, Playwright (Chromium)

---

## System Architecture

```mermaid
flowchart LR
  Web["apps/web\nReact 19 + Vite SPA\n(Vercel)"]
  Shared["@krikbuzz/shared\nZod Schemas & TS Types"]
  Api["apps/api\nExpress 5 REST API\n(Railway / Render)"]
  Ws["Native ws Hub\n/ws?matchId&since"]
  Sim["Demo Simulator\n(DB-leased, 2.5s loop)"]
  Db[("Neon PostgreSQL\nPrisma ORM 6\n(7 migrations)")]
  Gemini["Google Gemini\nREST API"]
  SportScore["SportScore\nPublic Cricket API"]

  Web -->|HTTPS REST + Bearer JWT| Api
  Web -->|RFC 6455 JSON / WSS| Ws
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

### Architecture Highlights

- **Frontend (`apps/web`):** Static Vite SPA using the Stitch Broadcast light editorial palette (`#f8fafc` canvas, `#ffffff` cards, `#071b39` navy, `#c2480b` orange, `#06684e` green) and bundled KrikBuzz PNG logos/favicons.
- **Backend (`apps/api`):** Layered Express 5 service (`routes/` → `controllers/` → `services/` → `repositories/`) with centralized `AppError` handling, comma-separated `FRONTEND_URL` CORS allowlist, and graceful `SIGINT`/`SIGTERM` shutdown.
- **Database (`apps/api/prisma`):** PostgreSQL on Neon with 7 committed migrations (`init`, `phase3_match_engine`, `phase4_predictions_leaderboard`, `phase5_fan_chat`, `phase6_ai_commentary`, `phase9_innings_summary`, `add_cycle_number`).
- **Real-Time (`apps/api/src/ws/server.ts`):** Standard `ws` library with match-scoped rooms, `30s` heartbeat, and replay/live buffering registered before any async DB query so zero events are dropped or duplicated on reconnect.

---

## AI Features & Google Gemini Usage

All Gemini calls use Node.js native `fetch` with `AbortSignal.timeout(...)` and the server-only `GEMINI_API_KEY` passed via the `x-goog-api-key` header (never exposed to the browser or logged):

1. **Fan Chat Moderation:** Deterministic abuse pre-screen followed by Gemini `ALLOW`/`BLOCK` classification (`4s` timeout, fail-closed `503` on provider errors, zero PII sent).
2. **Async Ball Commentary:** Fire-and-forget generation after ball commit & WS broadcast; persisted in `ball_commentaries` before emitting WS `type: "commentary"`. Skipped cleanly on failure (never fabricates commentary).
3. **Ask the Match:** Grounded Q&A over a bounded DB context (match summary, aggregates, recent balls, leaderboard — **never** chat messages or PII) with prompt-injection protections and explicit refusal for unavailable facts.
4. **AI Match Analyst (Innings Recap):** Backend computes exact over/boundary/wicket stats; Gemini turns verified stats into structured JSON (`headline`, `recap`, `scoringPattern`, `keyMoments`, `assessment`). Code rejects any cited sequence number not present in the innings' persisted balls.
5. **Real Match Scorecard Insights:** Grounded commentary generated strictly from SportScore scorecard & numeric over fields, fingerprinted with SHA-256 to avoid duplicate generation on unchanged polls (`30s` per-match cooldown, in-memory cache).

See [docs/AI_USAGE.md](docs/AI_USAGE.md) and [docs/AI_DESIGN.md](docs/AI_DESIGN.md) for full details.

---

## SportScore Cricket Data Integration

- Uses read-only public SportScore endpoints (`widget/matches` for list, `v1/match` for detail/scorecard/numeric over breakdown, `v1/player` for available player bios).
- Normalized strictly via Zod in `apps/api/src/services/sportscore.service.ts` and kept completely isolated from internal Prisma match IDs and the `demo` simulator.
- Visible **Powered by SportScore** attribution links to <https://sportscore.com/> wherever external data appears.
- **Provider limitations:** Current public endpoints return today's schedule only (ignoring historical `date`/`team` filters), do not include text ball-by-ball commentary, and player profiles do not provide career averages/economy.

---

## Local Setup & Installation

### 1. Prerequisites

- Node.js `>= 20.0.0` and npm `>= 10.0.0`
- PostgreSQL database (Neon pooled + direct URLs recommended)
- Optional: Google Gemini API key (`GEMINI_API_KEY`) for live AI features

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy [.env.example](.env.example) to **`apps/api/.env`** and replace placeholder values with your own credentials (never commit `.env` files).

### 4. Database Setup & Prisma Migrations

```bash
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:deploy
```

*(To author new migrations during development, run `npm run prisma:migrate:dev --workspace=@krikbuzz/api -- --name <migration_name>`.)*

### 5. Run Development Servers

```bash
npm run dev
```

- Frontend: `http://localhost:5173` (proxies `/api` and `/ws` to `http://localhost:4000`)
- Backend API: `http://localhost:4000`
- WebSocket: `ws://localhost:4000/ws?matchId=demo&since=0`

### Development & Production Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Build `@krikbuzz/shared` and start API + Web dev servers |
| `npm run dev:api` | Start API server with hot reload (`tsx watch`) |
| `npm run dev:web` | Start Vite frontend dev server |
| `npm run build` | Build `shared`, `api`, and `web` for production |
| `npm run build:shared` | Build `@krikbuzz/shared` |
| `npm run build:api` | Build `@krikbuzz/api` |
| `npm run build:web` | Type-check and bundle `@krikbuzz/web` (`apps/web/dist`) |
| `npm run typecheck` | Build `shared` and type-check all workspaces |
| `npm run lint` | Run ESLint across the monorepo |
| `npm run test` | Build `shared` and run Vitest suites in `api` and `web` |
| `npm run test:e2e` | Run Playwright E2E suite (Chromium) |
| `npm run prisma:validate` | Validate `apps/api/prisma/schema.prisma` |
| `npm run prisma:generate` | Generate Prisma Client |
| `npm run prisma:migrate:deploy` | Apply committed migrations in production |

---

## Environment Variables

### Backend (`apps/api`)

| Variable | Required | Example Placeholder | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | Yes | `production` | Runtime environment (`development`, `test`, `production`) |
| `PORT` | Yes | `4000` | HTTP/WebSocket listening port |
| `FRONTEND_URL` | Yes | `https://your-app.vercel.app` | Comma-separated allowed CORS origin(s) |
| `DATABASE_URL` | Yes (prod) | `postgresql://USER:PASSWORD@HOST-pooler.../DB?sslmode=require&pgbouncer=true` | Neon pooled connection string (runtime) |
| `DIRECT_URL` | Migrations | `postgresql://USER:PASSWORD@HOST.../DB?sslmode=require` | Neon direct connection string (Prisma CLI) |
| `JWT_SECRET` | Yes (prod) | `replace-with-32-plus-char-random-secret` | `HS256` signing secret (`>= 32` chars in prod) |
| `JWT_EXPIRES_IN` | No | `1h` | Default token lifetime (`rememberMe` uses `30d`) |
| `BCRYPT_ROUNDS` | No | `12` | Password hashing cost (`10–15`) |
| `SIMULATOR_ENABLED` | No | `true` | Runs continuous `demo` simulator when DB is set |
| `SIMULATOR_INTERVAL_MS` | No | `2500` | Delivery cadence (`500–3000ms`) |
| `GEMINI_API_KEY` | AI features | `your-gemini-api-key-here` | Server-only Google Gemini API key |

### Frontend (`apps/web` / Vercel)

| Variable | Required | Example Placeholder | Description |
| --- | --- | --- | --- |
| `VITE_API_URL` | Yes (prod) | `https://your-api-host.example.com` | Deployed backend base URL (no trailing slash) |
| `VITE_WS_URL` | Optional | `wss://your-api-host.example.com` | WebSocket origin (auto-derived from `VITE_API_URL` if unset) |

---

## REST API & WebSocket Overview

| Method & Path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Returns HTTP `200` with exact `{"status":"ok"}` |
| `POST /api/auth/signup` | Public | Register `fan` account (12+ char strong password) |
| `POST /api/auth/login` | Public | Authenticate (`rememberMe: true` issues `30d` token) |
| `GET /api/auth/me` | Bearer | Return authenticated user profile |
| `PATCH /api/auth/me` | Bearer | Update display name (email/role immutable) |
| `POST /api/auth/forgot-password` | Public | Rate-limited (`503` until email provider configured) |
| `POST /api/auth/reset-password` | Public | Rate-limited (`503` until email provider configured) |
| `POST /api/contact` | Public | Rate-limited, validated (`503` until email provider configured) |
| `GET /api/matches` | Public | List internal simulation matches |
| `GET /api/matches/:id` | Public | Single match summary |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Ordered balls with `sequenceNumber > since` |
| `POST /api/matches/:id/simulate` | `admin` | Advance one scripted delivery |
| `POST /api/matches/:id/predictions` | `fan` | Submit over bucket (`0-5`, `6-10`, `11+`) |
| `GET /api/matches/:id/leaderboard` | Public | Ranked leaderboard |
| `POST /api/matches/:id/chat` | `fan` | Moderated chat (`5 / 10s` rate limit) |
| `POST /api/matches/:id/ask` | Public | Grounded Gemini Q&A |
| `GET /api/matches/:id/summaries` | Public | Persisted AI Match Analyst innings recaps |
| `GET /api/external/matches` | Public | Cached SportScore match list (`60s` TTL) |
| `GET /api/external/matches/:slug` | Public | Cached SportScore detail, scorecard & over breakdown (`40s` TTL) |
| `GET /api/external/matches/:slug/commentary` | Public | Grounded Gemini scorecard insight |
| `GET /api/external/players/:slug` | Public | Cached SportScore player bio (`10m` TTL) |

**Native WebSocket:** `wss://<api-host>/ws?matchId=<id>&since=<seq>` — emits JSON frames with `type`: `connection.ack`, `ball`, `chat`, `commentary`, `innings.summary`, and `error`.

Full contracts: [docs/API_CONTRACT.md](docs/API_CONTRACT.md) and [docs/WEBSOCKET_CONTRACT.md](docs/WEBSOCKET_CONTRACT.md).

---

## Production Deployment

> **Why split hosting is required:** `apps/api` maintains a persistent **RFC 6455 WebSocket server** (`/ws` via `ws`) and a continuous background **`demo` simulator** loop (`2500ms` interval). **Vercel Serverless Functions** are stateless, short-lived HTTP handlers that cannot maintain long-lived WebSocket connections or background timers. Deploy the **frontend (`apps/web`) on Vercel** and the **backend (`apps/api`) on an always-on Node.js host** (Railway, Render, Fly.io, or a VPS).

### 1. Deploy Backend (`apps/api`) — Railway / Render

- **Node.js Version:** Pinned to **22 LTS** via `.node-version` and `engines.node` (`22.x`).
- **Root Directory:** `.` *(repository root so npm workspaces link `@krikbuzz/shared`)*
- **Build Command:** `npm install --include=dev && npm run build:shared && npm run build:api` *(note: `build:api` automatically runs `prisma generate` before `tsc`)*
- **Start Command:** `npm run prisma:migrate:deploy && npm run start --workspace=@krikbuzz/api`
- **Health Check:** `/api/health` → `200 {"status":"ok"}`
- Set `NODE_ENV=production`, `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` (`>= 32` chars), `FRONTEND_URL`, `GEMINI_API_KEY`, `SIMULATOR_ENABLED=true`, and `SIMULATOR_INTERVAL_MS=2500`.

### 2. Deploy Frontend (`apps/web`) — Vercel

The repository includes [vercel.json](vercel.json) configured for monorepo builds and SPA routing:

- **Framework Preset:** `Vite`
- **Root Directory:** `.`
- **Install Command:** `npm install`
- **Build Command:** `npm run build:shared && npm run build:web`
- **Output Directory:** `apps/web/dist`
- Set `VITE_API_URL` (your deployed backend HTTPS URL, no trailing slash) and optionally `VITE_WS_URL`.
- After Vercel assigns your domain, add it to the backend's `FRONTEND_URL` and restart the backend to enable CORS.

---

## Testing

```bash
npm run prisma:validate
npm run typecheck
npm run lint
npm run build
npm run test
npm run test:e2e
```

See [docs/TESTING_STRATEGY.md](docs/TESTING_STRATEGY.md) and the **Final Report** / [docs/SUBMISSION_CHECKLIST.md](docs/SUBMISSION_CHECKLIST.md) for current verified results (Vitest API & web suites + Playwright Chromium responsive sweep across `1440px`, `1280px`, `1024px`, `768px`, `390px`, and `375px`).

---

## Known Limitations & Unconfigured Services

- **Email delivery not configured:** `forgot-password`, `reset-password`, and `contact` return `503 EMAIL_PROVIDER_NOT_CONFIGURED` until an email service (e.g., Resend, Postmark, or SMTP) is integrated.
- **Persistent object storage not configured:** Profile photo upload is intentionally disabled (no temporary local disk uploads); users display initials avatars.
- **SportScore free-tier limits:** Today's fixtures only (no multi-date archive), numeric over totals only (no text ball-by-ball commentary), and no career player averages/economy.
- **Single-instance in-memory state:** Rate limiters, SportScore caches, and external AI commentary caches are process-local.

---

## Contributing & License

Contributions and bug reports are welcome via issues or pull requests on [GitHub](https://github.com/SurajMahto006/KrikBuzz-Live-Cricket.-Deeper-Insights.). Please do not commit `.env` files, secrets, or build artifacts.

**License:** No open-source `LICENSE` file is currently included in this repository (`private: true` in `package.json`). Contact the repository owner before redistributing.

---

## Documentation Index

- [ARCHITECTURE.md](ARCHITECTURE.md) — System design & concurrency guarantees
- [docs/API_CONTRACT.md](docs/API_CONTRACT.md) — REST endpoints
- [docs/WEBSOCKET_CONTRACT.md](docs/WEBSOCKET_CONTRACT.md) & [docs/REALTIME_DESIGN.md](docs/REALTIME_DESIGN.md) — Native WebSocket & replay handoff
- [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) — Schema & migrations
- [docs/AI_DESIGN.md](docs/AI_DESIGN.md) & [docs/AI_USAGE.md](docs/AI_USAGE.md) — Gemini design, grounding & safety
- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) — Feature matrix
- [docs/PROGRESS.md](docs/PROGRESS.md) — Milestone progress ledger
- [docs/SUBMISSION_CHECKLIST.md](docs/SUBMISSION_CHECKLIST.md) — Readiness checklist & evaluator walkthrough
