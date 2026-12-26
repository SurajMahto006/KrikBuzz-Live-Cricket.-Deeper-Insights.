# Krikbuzz Live — Architecture

This document explains the key architectural decisions behind **Phase 1: Project Foundation and Infrastructure** for the India AI Open Round 2 challenge.

## 1. Monorepo Layout (npm Workspaces)

```text
.
├── apps/
│   ├── api/            # Express + TypeScript REST API, Prisma ORM, native ws server
│   └── web/            # React + TypeScript + Vite + Tailwind CSS frontend
├── packages/
│   └── shared/         # Shared Zod schemas and TypeScript domain types
├── docs/
│   └── WEBSOCKET_CONTRACT.md
├── .env.example
├── ARCHITECTURE.md
└── README.md
```

**Why npm workspaces?**
It keeps frontend, backend, and shared validation schemas in a single repository with zero external monorepo tooling (no Turborepo/Nx overhead needed in Phase 1), while enforcing a single source of truth for API contracts (`@krikbuzz/shared`).

## 2. Backend Layering

The Express application in `apps/api/src/` separates concerns cleanly:

- `config/env.ts` — Zod-based startup configuration and validation.
- `lib/prisma.ts` — Singleton `PrismaClient` instance guarded via `globalThis`.
- `lib/errors.ts` — Typed `AppError` for predictable HTTP status codes and error codes.
- `middleware/errorHandler.ts` — Centralized 404, Zod, malformed JSON, and fallback error handler.
- `routes/` → `controllers/` → `services/` — Thin routing, HTTP mapping, and domain logic separation.
- `ws/server.ts` — Native `ws` WebSocket server mounted on the same `http.Server` at `/ws`.
- `app.ts` / `server.ts` — Separates Express app creation (easily testable with Supertest) from socket binding and graceful `SIGINT`/`SIGTERM` shutdown.

## 3. Native WebSocket Choice (`ws` vs Socket.IO)

The evaluation harness requires a standard WebSocket endpoint at:

```text
/ws?matchId=<id>&since=<seq>
```

Socket.IO adds a custom framing protocol (Engine.IO handshake) that is not wire-compatible with raw WebSocket clients. Using `ws` directly guarantees compatibility with browsers, Node.js `ws`, Python `websockets`, and evaluator scripts.

## 4. Database Schema & Replay Design

Prisma schema and migrations live inside `apps/api/prisma/schema.prisma`, targeting PostgreSQL.

Phase 1 models:

- **`User`** — `id`, `name`, `email` (unique), `passwordHash` (never plaintext), `role` (`FAN | SCORER | ADMIN`), timestamps.
- **`Match`** — `id`, `title`, `teamA`, `teamB`, `venue`, `format` (`T20 | ODI | TEST`), `status` (`SCHEDULED | LIVE | INNINGS_BREAK | COMPLETED | ABANDONED`), `startTime`, timestamps.
- **`Ball`** — `id`, `matchId`, `sequenceNumber`, `innings`, `over`, `ballNumber`, `runs`, `wickets`, `extras`, `extraType`, `commentary`, `createdAt`.

**Critical constraint:** `@@unique([matchId, sequenceNumber])` on `Ball`. This enforces strict, gap-free event ordering per match and enables deterministic WebSocket reconnect replay (`WHERE match_id = ? AND sequence_number > since ORDER BY sequence_number ASC`).

## 5. Environment Validation Strategy

`apps/api/src/config/env.ts` validates environment variables with Zod at startup:

- `PORT` and `FRONTEND_URL` have sensible local defaults (`4000` and `http://localhost:5173`).
- `DATABASE_URL` and `JWT_SECRET` are **strictly required in `production`** so misconfigured deployments fail fast. In `development`/`test`, they are optional so Phase 1 health checks and tests can run before a database is provisioned.
- `GEMINI_API_KEY` is optional in Phase 1 because AI commentary, moderation, and Ask the Match are deferred to later phases.

## 6. Frontend Foundation

`apps/web` uses React 19, Vite, TypeScript, and Tailwind CSS v4:

- Dark navy/charcoal palette with restrained emerald green accents suited for a live cricket product.
- Shared `HealthResponseSchema` from `@krikbuzz/shared` validates `GET /api/health` responses at runtime.
- Clear loading, connected, and error states with manual retry.
- Vite dev server proxies `/api` and `/ws` to `http://localhost:4000`, avoiding CORS friction locally while `VITE_API_URL` supports separate-origin deployments.
- Zero fake scores or mock match data.

## 7. Security Baseline

- No secrets committed; `.env` is ignored via `.gitignore`.
- Passwords will only ever be stored as hashes (`password_hash`).
- `x-powered-by` disabled; JSON body size limited to `1mb`.
- CORS restricted to `FRONTEND_URL`.
- Centralized error handler hides stack traces and internal messages in production.
