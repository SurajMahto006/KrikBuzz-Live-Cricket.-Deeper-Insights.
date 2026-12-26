# AGENTS.md — Krikbuzz Live Project Instructions

This file defines persistent engineering rules and context for AI agents working in **Krikbuzz Live** (`India AI Open Round 2`).

## Source of Truth Hierarchy

Read only what is relevant before making changes:

1. [docs/PROGRESS.md](docs/PROGRESS.md) — Current implementation status and next phase tasks.
2. [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) — Non-negotiable challenge contracts and feature matrix.
3. [docs/API_CONTRACT.md](docs/API_CONTRACT.md) — REST endpoints (`POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/health`, etc.).
4. [docs/WEBSOCKET_CONTRACT.md](docs/WEBSOCKET_CONTRACT.md) and [docs/REALTIME_DESIGN.md](docs/REALTIME_DESIGN.md) — Native `ws` endpoint `/ws?matchId=<id>&since=<seq>`.
5. [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) — PostgreSQL + Prisma schema and sequence invariants.
6. [docs/AI_DESIGN.md](docs/AI_DESIGN.md) — Gemini commentary, moderation, and Ask the Match design.
7. [docs/TESTING_STRATEGY.md](docs/TESTING_STRATEGY.md) — Verification expectations per change type.
8. [docs/DECISIONS.md](docs/DECISIONS.md) — Architectural decisions, known discrepancies, and dependency notes.
9. [ARCHITECTURE.md](ARCHITECTURE.md) and [README.md](README.md) — High-level overview and setup commands.

## Hard Rules (Never Violate)

- **Exact auth routes:** Signup is `POST /api/auth/signup` (never `/register`). Login is `POST /api/auth/login`.
- **Exact roles:** Application roles are `fan` and `admin`. Note the current Phase 1 Prisma enum discrepancy recorded in [docs/DECISIONS.md](docs/DECISIONS.md) (`FAN | SCORER | ADMIN` in `schema.prisma`); align it via migration in Phase 2 rather than expanding roles further.
- **Exact health check:** `GET /api/health` requires no auth and returns HTTP `200` with exact body `{"status":"ok"}`.
- **Native WebSocket only:** `/ws?matchId=<id>&since=<seq>` uses the `ws` library with JSON text frames. Do not replace `/ws` with Socket.IO.
- **Sequence ordering:** Every ball event has a strictly increasing `sequenceNumber` unique per `matchId` (`@@unique([matchId, sequenceNumber])`). Reconnect replay must query `sequence_number > since` ordered ascending.
- **No plaintext passwords & no committed secrets:** Hash passwords before storage. Keep `.env` untracked. Never log or commit API keys or JWT secrets.
- **No fake claims or mock data:** Do not fake live scores, pretend migrations ran, or mark unverified checks as passed.
- **Minimal scoped changes:** Preserve working Phase 1 code. Do not run `npm audit fix --force`.

## Installed Workspace Skills (`.agents/skills/`)

Seven verified MIT-licensed skills from `OpenSelfHosting/skills` are installed locally:

- `api-contract-review` — Use when adding/changing REST or WebSocket contracts.
- `database-migration-review` — Use when changing `apps/api/prisma/schema.prisma` or adding migrations.
- `security-review` — Use before completing auth, RBAC, chat moderation, or env/config changes.
- `test-driven-changes` — Use when implementing Phase 2+ behavior changes and regression tests.
- `systematic-debugging` — Use when diagnosing bugs, WS disconnects, or failing tests.
- `code-review` — Use when reviewing staged diffs or PRs.
- `dependency-health` — Use when evaluating package upgrades or `npm audit` findings.

## Conventions

- Monorepo: npm workspaces (`packages/shared`, `apps/api`, `apps/web`).
- Validation: Zod schemas in `@krikbuzz/shared` for API boundaries and in `apps/api/src/config/env.ts` for env vars.
- API layers: `routes/` → `controllers/` → `services/`, with `AppError` and centralized `errorHandler`.
- TypeScript: strict mode, ES modules (`"type": "module"`), `NodeNext` resolution in `shared`/`api`.
- Verify changes with `npm run typecheck`, `npm run lint`, `npm run build`, and relevant `npm test` runs when application code changes.
