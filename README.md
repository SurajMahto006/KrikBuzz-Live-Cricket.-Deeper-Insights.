<p align="center">
  <img src="apps/web/src/assets/krikbuzz-logo-horizontal.png" alt="KrikBuzz — Live Cricket. Deeper Insights." width="320" />
</p>

<h1 align="center">KrikBuzz — Live Cricket. Deeper Insights.</h1>

<p align="center">
  Real-time cricket match centre combining live <strong>SportScore</strong> fixtures &amp; scorecards, grounded <strong>Google Gemini</strong> AI match intelligence, native <strong>RFC 6455 WebSocket</strong> streaming with replay, over predictions, leaderboard, and moderated fan chat.
</p>

<p align="center">
  <a href="https://krikbuzz-live-cricket-deeper-insigh.vercel.app/"><strong>Live Demo</strong></a> ·
  <a href="https://github.com/SurajMahto006/KrikBuzz-Live-Cricket.-Deeper-Insights."><strong>GitHub Repository</strong></a> ·
  <a href="docs/API_CONTRACT.md"><strong>API Contract</strong></a> ·
  <a href="docs/WEBSOCKET_CONTRACT.md"><strong>WebSocket Contract</strong></a> ·
  <a href="ARCHITECTURE.md"><strong>Architecture</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-22_LTS-339933?logo=node.js&logoColor=white" alt="Node.js 22 LTS" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white" alt="Express 5" />
  <img src="https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white" alt="Neon PostgreSQL" />
  <img src="https://img.shields.io/badge/Prisma-6.19-2D3748?logo=prisma&logoColor=white" alt="Prisma 6.19" />
  <img src="https://img.shields.io/badge/WebSocket-RFC_6455_ws-06684E" alt="Native WebSocket" />
  <img src="https://img.shields.io/badge/Gemini-2.5_Flash-C2480B?logo=googlegemini&logoColor=white" alt="Google Gemini" />
</p>

---

## Introduction

**KrikBuzz** is an npm workspaces monorepo built for the **India AI Open Round 2** challenge. It keeps **real live cricket coverage** strictly separated from **interactive match simulation** so fans and evaluators always know what they are viewing:

- **Live Cricket (`/`):** Real cricket fixtures, innings scores, numeric over-by-over breakdowns, scorecards, available player profiles, and grounded scorecard-based AI insights supplied via **SportScore** (with visible attribution to [SportScore](https://sportscore.com/)).
- **Match Centre (`/match-centre`, marked `Simulation`):** A continuous simulated match (`demo`, cycling every `2.5s`) showcasing native WebSocket delivery streaming, gap-free reconnect replay, over predictions, leaderboard rankings, moderated fan chat, AI ball commentary, Ask the Match, and automated **AI Match Analyst** innings recaps.

| Resource | Link |
| --- | --- |
| Live Frontend (Vercel) | <https://krikbuzz-live-cricket-deeper-insigh.vercel.app/> |
| Backend API (Render) | Deployed on Render (configured via `VITE_API_URL` on Vercel) |
| Source Repository | <https://github.com/SurajMahto006/KrikBuzz-Live-Cricket.-Deeper-Insights.> |

---

## Screenshots

| Desktop — Live Cricket & 4-Column Footer | Match Centre (`Simulation`) |
| :---: | :---: |
| ![KrikBuzz Desktop Live Cricket](docs/screenshots/desktop-live-cricket.png)<br />*Live fixtures capped at 5 per section, scorecard & AI match insight, SportScore attribution, and 4-column footer.* | ![KrikBuzz Match Centre Simulation](docs/screenshots/desktop-match-centre.png)<br />*Broadcast scoreboard strip, recent deliveries, live ball feed, predictions, leaderboard, and moderated fan chat.* |

| Mobile (`390px`) — Responsive Layout | Official Winner Celebration |
| :---: | :---: |
| ![KrikBuzz Mobile Live Cricket](docs/screenshots/mobile-live-cricket.png)<br />*Compact K symbol header, touch-friendly controls, and zero horizontal overflow down to `375px`.* | ![KrikBuzz Winner Celebration Modal](docs/screenshots/winner-celebration.png)<br />*Reduced-motion-safe result popup shown once per completed match per session.* |

*Screenshots were captured with Playwright Chromium from the built application using mocked external API responses and isolated test fixtures.*

---

## Key Features

### Live Cricket
- Default homepage prioritizing live fixtures, grouped into **Live**, **Upcoming**, and **Completed** sections.
- Compact list capped at **5 matches** initially with **`See more live matches`** / **`Show fewer`** controls.
- Header search modal and **Previous Matches** page (`/previous-matches`) filtering by team, tournament, status, and date range.
- Clickable scorecard batters and bowlers backed by `GET /api/external/players/:slug` (unlisted players stay non-clickable).
- Numeric over-by-over run breakdowns when supplied by SportScore, plus friendly stale/unavailable states that never fall back to simulated data.
- Visible **Powered by SportScore** attribution wherever external data appears.

### Match Centre and Real-Time Streaming
- Clearly labeled **`Simulation`** environment running match ID `demo` continuously (`2.5s` default interval) with atomic PostgreSQL persistence (`SELECT ... FOR UPDATE`).
- Native RFC 6455 WebSocket endpoint (`/ws?matchId=<id>&since=<seq>`) using `ws` (no Socket.IO) with match-scoped rooms, `30s` heartbeat, and buffered replay/live handoff.
- Monotonically increasing `sequenceNumber` preserved across continuous `cycleNumber` resets without deleting historical rows.
- Official match-winning celebration popup deduplicated per match per session via `sessionStorage` and respecting `prefers-reduced-motion`.
- Admin-only manual simulation endpoint (`POST /api/matches/:id/simulate`).

### AI Match Intelligence
- **Real Match Scorecard Insights (`GET /api/external/matches/:slug/commentary`):** Concise Gemini analysis generated strictly from verified SportScore scorecard and numeric over fields, fingerprinted with SHA-256 and cooled down (`30s`/match) to prevent duplicate calls.
- **Async Ball Commentary:** Generated fire-and-forget after ball commit and WS broadcast; persisted in `ball_commentaries` before emitting WS `type: "commentary"`. Skipped cleanly on failure (never fabricates fallback text).
- **Ask the Match (`POST /api/matches/:id/ask`):** Grounded Q&A over bounded DB context (match state, aggregates, recent balls, leaderboard — never chat messages or PII) with prompt-injection defenses and explicit refusal when data is unavailable.
- **AI Match Analyst (`GET /api/matches/:id/summaries`):** Automated innings recap on `INNINGS_BREAK` and `COMPLETED`, using backend-calculated statistics and validating every cited delivery sequence number before persisting and broadcasting WS `innings.summary`.

### Predictions and Leaderboard
- Fan-only over runs predictions (`0-5`, `6-10`, `11+`), locked atomically under the same row lock as the over's first delivery (including wides and no-balls).
- Scored once when a 6-legal-ball over completes: **10 pts** exact, **3 pts** adjacent, **0 pts** miss.
- Persistent match leaderboard with deterministic tie-breaking (`totalPoints DESC`, `correctPredictions DESC`, `totalPredictions ASC`, `displayName ASC`, `userId ASC`).

### Fan Engagement
- Match-scoped persistent fan chat (`POST /api/matches/:id/chat`) with broadcast via WS `type: "chat"` after commit.
- Two-stage moderation: deterministic abuse pre-screen (`422`) followed by fail-closed Gemini moderation (`503` when unavailable).
- Concurrency-safe sliding-window rate limit (**5 messages / 10 seconds** per user, `429` with `Retry-After`).
- Complete navigation with 4-column footer (`Explore`, `Company`, `Support`, `Legal`) and dedicated **Help Centre**, **FAQs**, **About Us**, **Contact Us**, **Privacy Policy**, and **Terms of Service** pages.

### Authentication and Security
- `POST /api/auth/signup` (always creates `fan`, **12+ character** strong password policy with uppercase, lowercase, number, and special character) and `POST /api/auth/login` with real **Keep me signed in (30 days)** expiry (`localStorage` vs `sessionStorage`).
- `bcrypt` password hashing, `HS256` JWTs (`alg: none` rejected), server-side `fan` / `admin` RBAC middleware, and authenticated `/profile` management (`GET/PATCH /api/auth/me`).
- Comma-separated normalized `FRONTEND_URL` CORS allowlist (no wildcard `*` with credentials) and rate-limited `forgot-password`, `reset-password`, and `contact` endpoints that fail honestly with `503 EMAIL_PROVIDER_NOT_CONFIGURED` until an email provider is configured.

---

## Architecture

```mermaid
flowchart LR
  Web["apps/web\nReact 19 + Vite SPA\n(Vercel)"]
  Shared["@krikbuzz/shared\nZod Schemas & TS Types"]
  Api["apps/api\nExpress 5 REST API\n(Render)"]
  Ws["Native ws Hub\n/ws?matchId&since"]
  Sim["Demo Simulator\n(DB-leased, 2.5s loop)"]
  Db[("Neon PostgreSQL\nPrisma ORM 6.19\n(7 migrations)")]
  Gemini["Google Gemini\nREST API"]
  SportScore["SportScore\nPublic Cricket API"]

  Web -->|HTTPS REST + Bearer JWT| Api
  Web -->|WSS JSON / RFC 6455| Ws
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

### System Workflow

1. **Frontend → API:** `apps/web` consumes REST endpoints via typed Zod-validated wrappers in `apps/web/src/services/api.ts`, attaching `Bearer <token>` for protected routes.
2. **API → PostgreSQL:** `apps/api` validates input with `@krikbuzz/shared` schemas and persists users, matches, balls, predictions, chat messages, commentaries, and innings summaries in Neon PostgreSQL via Prisma (`SELECT ... FOR UPDATE` for atomic scoring, sequence monotonicity, and prediction locking).
3. **API → External Providers:** Read-only SportScore requests are cached in memory (`60s` list / `40s` detail / `10m` player) and normalized strictly via Zod. Google Gemini requests use native `fetch` with timeouts, `x-goog-api-key` headers, and zero PII/secrets.
4. **API → WebSocket → Frontend:** After a ball, chat message, commentary, or innings summary commits to PostgreSQL, `wsHub` broadcasts JSON frames to clients subscribed to that `matchId`. Reconnecting clients pass `since=<lastSeq>` and receive buffered live handoff without gaps or duplicates.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, `lucide-react` |
| **Backend** | Node.js **22 LTS**, Express 5, TypeScript 5.8, native `ws` (`RFC 6455`), `bcryptjs`, `jsonwebtoken` (`HS256`), Zod |
| **Database** | PostgreSQL (Neon — pooled runtime + direct migration URLs), Prisma ORM `6.19.3` (`7` migrations) |
| **AI & External Data** | Google Gemini REST API (`gemini-2.5-flash` via native `fetch`), SportScore public cricket API |
| **Testing & Tooling** | npm workspaces, Vitest, Supertest, Playwright (Chromium), ESLint, Prettier |

---

## Repository Structure

```text
.
├── apps/
│   ├── api/                 # Express 5 API, Prisma schema (7 migrations), /ws hub, simulator
│   └── web/                 # React 19 + Vite SPA, KrikBuzz logo & favicons, Stitch light UI
├── packages/
│   └── shared/              # Shared Zod validation schemas & TypeScript contracts
├── docs/                    # Architecture, API/WS/DB/AI specs, screenshots & checklist
├── e2e/                     # Playwright E2E and responsive layout specs
├── .env.example             # Safe environment variable placeholders
├── .node-version            # Pins Node.js 22 LTS
├── vercel.json              # Vercel build & SPA rewrite config for apps/web
├── ARCHITECTURE.md
└── README.md
```

---

## Local Installation & Setup

### 1. Prerequisites

- **Node.js 22 LTS** (pinned via `.node-version` and `engines.node: "22.x"`) and **npm `>= 10.0.0`**
- PostgreSQL database (Neon pooled + direct URLs recommended)
- Optional: Google Gemini API key (`GEMINI_API_KEY`) for live AI features

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment

Copy [.env.example](.env.example) to **`apps/api/.env`** and fill in your credentials. Never commit `.env` files.

### 4. Validate, Generate & Migrate Database

```bash
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:deploy
```

### 5. Run Locally

```bash
npm run dev
```

- Frontend: `http://localhost:5173` (Vite proxies `/api` and `/ws` to `http://localhost:4000`)
- Backend API: `http://localhost:4000`
- WebSocket: `ws://localhost:4000/ws?matchId=demo&since=0`

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Build `@krikbuzz/shared` and start API + Web dev servers |
| `npm run dev:api` | Start API dev server (`tsx watch`) |
| `npm run dev:web` | Start Vite frontend dev server |
| `npm run build` | Build `shared`, `api` (runs `prisma generate` first), and `web` |
| `npm run build:shared` | Compile `@krikbuzz/shared` |
| `npm run build:api` | Generate Prisma Client and compile `@krikbuzz/api` |
| `npm run build:web` | Type-check and bundle `@krikbuzz/web` (`apps/web/dist`) |
| `npm run typecheck` | Build `shared` and type-check all workspaces |
| `npm run lint` | Run ESLint across the monorepo |
| `npm run format:check` | Check Prettier formatting |
| `npm run test` | Build `shared` and run Vitest suites in `api` and `web` |
| `npm run test:e2e` | Run Playwright E2E suite (Chromium) |
| `npm run prisma:validate` | Validate `apps/api/prisma/schema.prisma` |
| `npm run prisma:generate` | Generate Prisma Client |
| `npm run prisma:migrate:dev` | Create/apply development migrations |
| `npm run prisma:migrate:deploy` | Apply committed migrations in production |

---

## Environment Variables

### Backend (`apps/api` — Render / Local)

| Variable | Required | Placeholder Example | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | Yes | `production` | Runtime mode (`development`, `test`, `production`) |
| `PORT` | Yes | `4000` | HTTP/WS port (Render injects automatically) |
| `FRONTEND_URL` | Yes | `https://krikbuzz-live-cricket-deeper-insigh.vercel.app` | Comma-separated allowed CORS origins (trailing slashes stripped) |
| `DATABASE_URL` | Yes (prod) | `postgresql://USER:PASSWORD@HOST-pooler.../DB?sslmode=require&pgbouncer=true` | Neon pooled connection string |
| `DIRECT_URL` | Migrations | `postgresql://USER:PASSWORD@HOST.../DB?sslmode=require` | Neon direct connection string |
| `JWT_SECRET` | Yes (prod) | `replace-with-32-plus-char-random-secret` | `HS256` signing secret (`>= 32` chars in prod) |
| `JWT_EXPIRES_IN` | No | `1h` | Default token lifetime (`rememberMe: true` uses `30d`) |
| `BCRYPT_ROUNDS` | No | `12` | bcrypt cost factor (`10–15`) |
| `SIMULATOR_ENABLED` | No | `true` | Runs continuous `demo` simulator when DB is set |
| `SIMULATOR_INTERVAL_MS` | No | `2500` | Delivery interval (`500–3000ms`) |
| `GEMINI_API_KEY` | AI features | `your-gemini-api-key-here` | Server-only Google Gemini API key |

### Frontend (`apps/web` — Vercel)

| Variable | Required | Placeholder Example | Description |
| --- | --- | --- | --- |
| `VITE_API_URL` | Yes (prod) | `https://<your-render-service>.onrender.com` | Public HTTPS URL of your Render backend (no trailing slash) |
| `VITE_WS_URL` | Optional | `wss://<your-render-service>.onrender.com` | WebSocket origin (auto-derived from `VITE_API_URL` if unset) |

See [.env.example](.env.example) for the full template.

---

## Deployment (Vercel + Render)

> **Why split deployment is required:** `apps/api` runs a persistent RFC 6455 WebSocket server (`/ws` via `ws`) and a continuous `demo` simulator loop. Stateless Vercel Serverless Functions cannot hold long-lived WebSocket connections or background timers, so the frontend deploys on **Vercel** and the backend deploys on **Render**.

### Frontend — Vercel (`apps/web`)

Preconfigured by [vercel.json](vercel.json):

| Setting | Value |
| --- | --- |
| Framework Preset | `Vite` |
| Root Directory | `.` *(keeps `@krikbuzz/shared` workspace linking intact)* |
| Install Command | `npm install` |
| Build Command | `npm run build:shared && npm run build:web` |
| Output Directory | `apps/web/dist` |

Set `VITE_API_URL` (and optionally `VITE_WS_URL`) in Vercel Environment Variables.

### Backend — Render (`apps/api`)

| Setting | Value |
| --- | --- |
| Node.js Version | `22 LTS` (pinned via `.node-version` and `engines.node: "22.x"`) |
| Root Directory | `.` |
| Build Command | `npm install --include=dev && npm run build:shared && npm run build:api` |
| Start Command | `npm run prisma:migrate:deploy && npm run start --workspace=@krikbuzz/api` |
| Health Check Path | `/api/health` (`200 {"status":"ok"}`) |

Notice `apps/api/package.json` includes `@types/*` and `prisma` in `dependencies` and runs `prisma generate` inside `build` before `tsc`. Passing `--include=dev` guarantees root `typescript` is installed when `NODE_ENV=production` is set.

---

## API & WebSocket Documentation

- **REST API:** [docs/API_CONTRACT.md](docs/API_CONTRACT.md) — covers `GET /api/health`, auth (`/signup`, `/login`, `/me`, `/forgot-password`, `/reset-password`), `POST /api/contact`, match/balls/simulate, predictions/leaderboard, chat, Ask the Match, innings summaries, and SportScore `/api/external/*` endpoints.
- **WebSocket:** [docs/WEBSOCKET_CONTRACT.md](docs/WEBSOCKET_CONTRACT.md) & [docs/REALTIME_DESIGN.md](docs/REALTIME_DESIGN.md) — covers `/ws?matchId=<id>&since=<seq>`, `connection.ack`, `ball`, `chat`, `commentary`, `innings.summary`, `error`, and replay/live handoff guarantees.
- **Database:** [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) — Prisma schema, constraints, 7 migrations, and safe admin provisioning.
- **AI Design & Safety:** [docs/AI_DESIGN.md](docs/AI_DESIGN.md) & [docs/AI_USAGE.md](docs/AI_USAGE.md).

---

## Testing & Verification

```bash
npm run prisma:validate
npm run typecheck
npm run lint
npm run build
npm run test
npm run test:e2e
```

Verified local results (latest run prior to this documentation polish):
- **`npm run prisma:validate`:** passed (`schema.prisma` valid)
- **`npm run typecheck`:** passed (`@krikbuzz/shared`, `@krikbuzz/api`, `@krikbuzz/web`)
- **`npm run lint`:** passed (`0` errors; `2` non-blocking `react-refresh` warnings)
- **`npm run build`:** passed (`shared`, `api`, `web`)
- **`npm test`:** `@krikbuzz/api` **78/78 passed** (`11` test files) · `@krikbuzz/web` **11/11 passed** (`2` test files)
- **Playwright E2E (`chromium`):** **12/12 passed** across `auth`, `live-cricket`, `product-upgrade`, and `responsive` (`1440px`, `1280px`, `1024px`, `768px`, `390px`, `375px`)

---

## Known Limitations & Unconfigured Services

- **Email delivery not configured:** `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, and `POST /api/contact` validate inputs and rate-limit requests, returning `503 EMAIL_PROVIDER_NOT_CONFIGURED` until an email service (e.g., Resend, Postmark, or SMTP) is configured.
- **Profile photo storage not configured:** Avatar uploads are intentionally disabled rather than using temporary local disk storage; users display initials avatars.
- **SportScore free-tier limits:** Returns today's schedule only (ignores historical `date`/`team` filters), numeric over runs rather than text ball-by-ball commentary, and player bios without full career averages/economy.
- **Single-instance in-memory state:** Rate limiters, SportScore caches, and external AI commentary caches are stored in process memory.

---

## Contributing & License

Issues and pull requests are welcome on [GitHub](https://github.com/SurajMahto006/KrikBuzz-Live-Cricket.-Deeper-Insights.). Never commit `.env` files, API keys, credentials, or generated build outputs.

**License:** No `LICENSE` file is currently included in this repository (`"private": true` in `package.json`). Please contact the repository owner before redistributing.

---

## Documentation Index

- [ARCHITECTURE.md](ARCHITECTURE.md)
- [docs/API_CONTRACT.md](docs/API_CONTRACT.md)
- [docs/WEBSOCKET_CONTRACT.md](docs/WEBSOCKET_CONTRACT.md) & [docs/REALTIME_DESIGN.md](docs/REALTIME_DESIGN.md)
- [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md)
- [docs/AI_DESIGN.md](docs/AI_DESIGN.md) & [docs/AI_USAGE.md](docs/AI_USAGE.md)
- [docs/TESTING_STRATEGY.md](docs/TESTING_STRATEGY.md)
- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)
- [docs/PROGRESS.md](docs/PROGRESS.md)
- [docs/SUBMISSION_CHECKLIST.md](docs/SUBMISSION_CHECKLIST.md)
