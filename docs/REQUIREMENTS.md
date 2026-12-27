# Requirements & Implementation Status

This document tracks exact functional and non-functional requirements from the India AI Open Round 2 challenge alongside verified implementation status.

## Status Legend

- **Implemented & Verified** — Built and verified by automated checks/tests.
- **Implemented (DB Integration Pending)** — Code and unit/route tests pass; live PostgreSQL integration blocked pending `DATABASE_URL`.
- **Partially Implemented** — Foundational skeleton exists; core runtime behavior is still pending.
- **Pending** — Not yet implemented.

## 1. Non-Negotiable Challenge Contracts

| Requirement | Contract | Status |
| --- | --- | --- |
| Health check endpoint | `GET /api/health` (unauthenticated) → HTTP `200`, exact body `{"status":"ok"}` | **Implemented & Verified** |
| Native WebSocket endpoint | `ws://<host>:<port>/ws?matchId=<id>&since=<seq>` using `ws` library with JSON frames (`type: "ball"`, increasing `seq`) | **Implemented & Verified** (unit handoff race + live Neon replay) |
| Signup endpoint | `POST /api/auth/signup` (not `/register`) | **Implemented & Verified** (unit + live Neon integration) |
| Login endpoint | `POST /api/auth/login` | **Implemented & Verified** (unit + live Neon integration) |
| User roles | `fan`, `admin` | **Implemented & Verified** (Prisma migration `20261226144951_init` applied on Neon, `@krikbuzz/shared`, JWT, RBAC middleware) |

## 2. Functional Requirements Matrix

| ID | Feature | Requirement Summary | Status |
| --- | --- | --- | --- |
| FR-01 | Monorepo Foundation | npm workspaces (`apps/web`, `apps/api`, `packages/shared`), TS, ESLint, Prettier | **Implemented & Verified** |
| FR-02 | Frontend Shell | Responsive dark navy/charcoal UI with green accents, branding, loading/error states, API status indicator, zero fake scores | **Implemented & Verified** |
| FR-03 | Backend Foundation | Express + TS, CORS, JSON parsing, centralized error handler, Zod env validation, Prisma singleton, graceful shutdown | **Implemented & Verified** |
| FR-04 | Database Schema | Prisma PostgreSQL schema for `User`, `Match`, `Ball` with `fan`/`admin` roles, match/innings state, simulator cursor/lease, and unique `(matchId, sequenceNumber)` | **Implemented & Verified** (migrations `20261226144951_init` & `20261226145432_phase3_match_engine` applied to Neon) |
| FR-05 | Authentication & RBAC | `POST /api/auth/signup`, `POST /api/auth/login`, bcrypt password hashing, HS256 JWT auth, `authenticate` & `requireRole` (`fan`/`admin`) middleware | **Implemented & Verified** (unit + live Neon signup/login/duplicate checks; RBAC middleware verified via unit tests) |
| FR-06 | Match Read APIs | `GET /api/matches`, `GET /api/matches/:id`, `GET /api/matches/:id/balls?since=<seq>` (`{ balls: [...] }`) | **Implemented & Verified** (unit + live Neon REST checks) |
| FR-07 | Ball Ingestion & Simulator | Transactional `SELECT ... FOR UPDATE` persistence before broadcast, admin-only `POST /api/matches/:id/simulate`, deterministic `demo` 5-over fixture (`2.5s` default interval), cursor persistence, DB lease lock | **Implemented & Verified** (full 67-ball two-innings completion + restart safety + admin endpoint verified) |
| FR-08 | Live Scoreboard & Feed UI | Broadcast-grade dark navy/green React match centre with auth modal, match selector, scoreboard, ball-by-ball feed + AI commentary, predictions, leaderboard, fan chat, Ask the Match, admin-only simulate button, and native WS reconnect/replay | **Implemented & Verified** (typecheck/lint/build, 8/8 unit tests, Vite `/api` & `/ws` proxy smoke test; live visual browser check pending user launch) |
| FR-09 | WS Broadcast & Reconnect Replay | Broadcast live `type: "ball"` frames to match rooms; replay `sequence_number > since` from Neon with buffered dedup handoff | **Implemented & Verified** (50-client fan-out loopback max `23.482 ms` + replay/live handoff race + live Neon replay) |
| FR-10 | Over-Based Predictions | `POST /api/matches/:id/predictions` (fan only, buckets `0-5`/`6-10`/`11+`, `0`-indexed `over`), `FOR UPDATE` locking vs first ball (incl. wides/no-balls), duplicate prevention, exact `10` / adjacent `3` / miss `0` scored once on completed 6-legal-ball overs | **Implemented & Verified** (unit + live Neon race/restart checks) |
| FR-11 | Leaderboard | `GET /api/matches/:id/leaderboard` with rank, display name, total points, correct predictions, total predictions, deterministic tie-breaking | **Implemented & Verified** (unit + live Neon restart check) |
| FR-12 | Realtime Fan Chat | `POST /api/matches/:id/chat` (fan only, max `500` chars), concurrency-safe rate limit (`5` msgs / `10s` per user, `429`), PostgreSQL persistence, native WS `type: "chat"` broadcast to match room post-commit | **Implemented & Verified** (unit + live Neon persistence/policy checks) |
| FR-13 | AI Chat Moderation | Deterministic pre-screen (`422`) + Gemini REST moderation (`4s` timeout, `128` output tokens, JSON validated, no PII); fails closed (`503 MODERATION_UNAVAILABLE`) on timeout/error/malformed output/missing key | **Implemented & Verified** (`GEMINI_API_KEY` not configured locally — live Gemini call pending user key) |
| FR-14 | AI Commentary | Async non-blocking commentary per persisted ball (`BallCommentary` unique per `ballId`), grounded strictly in match/ball state, persisted before WS `type: "commentary"` broadcast; never blocks scoring or invents fallback text | **Implemented & Verified** (unit + live Neon unique persistence check; live Gemini call pending `GEMINI_API_KEY`) |
| FR-15 | Ask the Match | `POST /api/matches/:id/ask` returning `{ "answer": "..." }`, grounded in bounded persisted match/ball/prediction/leaderboard context (no chat/PII), prompt-injection hardened, fails closed with `503 AI_UNAVAILABLE` | **Implemented & Verified** (unit + live Neon context/503 checks; live Gemini call pending `GEMINI_API_KEY`) |

## 3. Non-Functional Requirements

| ID | Category | Requirement | Status |
| --- | --- | --- | --- |
| NFR-01 | Security | No plaintext passwords; no secrets committed; `.env` excluded by `.gitignore` | **Implemented** (baseline verified) |
| NFR-02 | Resilience | Env validation fails fast in `production`, allows Phase 1 dev without `GEMINI_API_KEY` | **Implemented** |
| NFR-03 | Data Integrity | Unique constraint `(match_id, sequence_number)` prevents duplicate/out-of-order replay | **Partially Implemented** (declared in schema; DB migration **Pending**) |
| NFR-04 | Reliability | Graceful shutdown closes WS clients, HTTP server, and Prisma client | **Implemented** |
| NFR-05 | Code Quality | Strict TypeScript, passing lint and production builds across all workspaces | **Implemented** |
