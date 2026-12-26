# Krikbuzz Live

Real-time cricket match centre built for the **India AI Open Round 2** challenge.

> **Status:** Phase 1 — Project Foundation & Infrastructure. Authentication, live scoring simulator, predictions, fan chat, and Gemini AI features are intentionally deferred to later phases.

## Tech Stack

- **Monorepo:** npm workspaces (`packages/shared`, `apps/api`, `apps/web`)
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4
- **Backend:** Node.js, Express 5, TypeScript, native `ws` WebSocket server
- **Database:** PostgreSQL, Prisma ORM 6
- **Shared Validation:** Zod

## Project Structure

```text
krikbuzz-live/
├── apps/
│   ├── api/            # Express API, Prisma schema & migrations, /ws server
│   └── web/            # React + Vite + Tailwind CSS application
├── packages/
│   └── shared/         # Shared Zod schemas and TypeScript types
├── docs/
│   └── WEBSOCKET_CONTRACT.md
├── .env.example
├── .gitignore
├── ARCHITECTURE.md
├── package.json
└── README.md
```

## Prerequisites

- Node.js `>= 20.0.0`
- npm `>= 10.0.0`
- PostgreSQL (required for running migrations and database-backed features)

## Getting Started

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   ```bash
   cp .env.example .env
   ```

   Update `DATABASE_URL` and `JWT_SECRET` when connecting a PostgreSQL database. `GEMINI_API_KEY` is optional in Phase 1.

3. **Run frontend and backend in development**

   ```bash
   npm run dev
   ```

   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:4000`
   - Health Check: `http://localhost:4000/api/health`
   - WebSocket Endpoint: `ws://localhost:4000/ws?matchId=<id>&since=<seq>`

   You can also run them individually:

   ```bash
   npm run dev:api
   npm run dev:web
   ```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Build shared types and start API + Web dev servers concurrently |
| `npm run dev:api` | Start the API server with hot reload (`tsx watch`) |
| `npm run dev:web` | Start the Vite frontend dev server |
| `npm run build` | Build `shared`, `api`, and `web` for production |
| `npm run typecheck` | Run TypeScript type checking across all workspaces |
| `npm run lint` | Run ESLint across source files |
| `npm run format` | Format files with Prettier |
| `npm run test` | Build shared package and run workspace test suites |
| `npm run prisma:validate` | Validate `apps/api/prisma/schema.prisma` |
| `npm run prisma:generate` | Generate Prisma Client |
| `npm run prisma:migrate:dev` | Create and apply a development migration |
| `npm run prisma:migrate:deploy` | Apply pending migrations in production |
| `npm run prisma:studio` | Open Prisma Studio |

## Database Setup & Migrations

Once PostgreSQL is running and `DATABASE_URL` is configured in `.env`:

```bash
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:dev --workspace=@krikbuzz/api -- --name init
```

## Health Check Contract

`GET /api/health` requires no authentication and returns HTTP `200` with exact JSON:

```json
{"status":"ok"}
```

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Architectural decisions and trade-offs.
- [docs/WEBSOCKET_CONTRACT.md](./docs/WEBSOCKET_CONTRACT.md) — Native WebSocket contract details.
