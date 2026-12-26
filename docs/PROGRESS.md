# Project Progress — Krikbuzz Live

Last updated: `2026-12-26` (P0 Recovery: Project Brain & Skills)

## Current Phase Summary

- **Phase 1 (Project Foundation & Infrastructure):** Completed & committed (`44478ff83e3765583f2ce16ecd02e2329707572e`, `chore: initialize Krikbuzz Live monorepo`).
- **P0 Recovery (Project Brain & Agent Skills):** Completed in working tree (not yet committed — no extra initial commit created).

## Completed (Verified)

- [x] Monorepo scaffold (`packages/shared`, `apps/api`, `apps/web`) with npm workspaces, TypeScript, ESLint, Prettier.
- [x] React frontend scaffold (dark navy/charcoal theme with restrained green accents, loading/error states, live `/api/health` status indicator, zero fake scores).
- [x] Express backend scaffold (CORS, JSON parsing, centralized error handler, Zod env validation, Prisma singleton, graceful shutdown).
- [x] Prisma schema validation (`prisma validate`) and Prisma Client generation (`v6.19.3`).
- [x] Health endpoint `GET /api/health` returning HTTP `200` and exact `{"status":"ok"}` (verified by Supertest and live HTTP probe).
- [x] Native WebSocket server skeleton at `/ws?matchId=<id>&since=<seq>` emitting `connection.ack` (verified by Vitest and live `ws` probe).
- [x] Initial Git commit (`44478ff83e3765583f2ce16ecd02e2329707572e`) with `.gitignore` excluding `node_modules/`, `dist/`, `*.tsbuildinfo`, and `.env*`; `.env.example` tracked.
- [x] Project Brain docs created (`AGENTS.md`, `docs/PRD.md`, `docs/REQUIREMENTS.md`, `docs/API_CONTRACT.md`, `docs/DATABASE_DESIGN.md`, `docs/REALTIME_DESIGN.md`, `docs/AI_DESIGN.md`, `docs/TESTING_STRATEGY.md`, `docs/DECISIONS.md`, `docs/PROGRESS.md`).
- [x] 7 verified MIT-licensed skills from `OpenSelfHosting/skills` installed into `.agents/skills/`: `api-contract-review`, `database-migration-review`, `security-review`, `test-driven-changes`, `systematic-debugging`, `code-review`, `dependency-health`.
- [x] Read-only `npm audit --json` inspection recorded (no dependencies changed, no `--force` fix applied).

## Partially Implemented

- [~] **Database schema:** `User`, `Match`, `Ball` (with `@@unique([matchId, sequenceNumber])`) validated in `apps/api/prisma/schema.prisma`, but actual PostgreSQL migration is **pending**. Role enum still lists `FAN | SCORER | ADMIN` and must be aligned to `fan` / `admin` before Phase 2 migration.
- [~] **Native WebSocket `/ws`:** Connection handshake and `connection.ack` work; room management, live ball broadcasting, and reconnect replay from PostgreSQL are **pending**.

## Pending

- [ ] Provision PostgreSQL + `.env` (`DATABASE_URL`, `JWT_SECRET`) and run initial Prisma migration (`init`) after aligning roles to `fan` / `admin`.
- [ ] Authentication & RBAC: `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me`, password hashing, JWT middleware.
- [ ] Match management & ball ingestion APIs + controlled match simulator.
- [ ] Live WebSocket broadcast and deterministic reconnect replay (`sequence_number > since`).
- [ ] Over-based predictions and ranked leaderboard.
- [ ] Realtime fan chat with Gemini AI moderation (plus safe fallback).
- [ ] AI commentary generation and grounded Ask the Match Q&A.
- [ ] Frontend integration with real matches, auth, WS live stream, predictions, leaderboard, chat, and AI panels.
- [ ] Deliberate dependency upgrade review for `npm audit` findings (`zod`, `vitest`, `prisma` CLI transitive deps).

## Open Issues / Notes

- Local environment has no PostgreSQL server or `DATABASE_URL` configured (`psql`, `postgres`, `docker` not on PATH).
- Original list of 7 proposed skill names was not present in this conversation history; verified catalogue of all 14 skills in `OpenSelfHosting/skills` was inspected and the 7 most relevant non-overlapping skills were installed.
- `npm install` previously warned about 5 packages with install scripts not yet in `allowScripts` (`@prisma/client`, `prisma`, `@prisma/engines`, `esbuild`).
