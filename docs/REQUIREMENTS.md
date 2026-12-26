# Requirements & Implementation Status

This document tracks exact functional and non-functional requirements from the India AI Open Round 2 challenge alongside verified implementation status.

## Status Legend

- **Implemented** — Built and verified in Phase 1.
- **Partially Implemented** — Foundational skeleton exists; core runtime behavior is still pending.
- **Pending** — Not yet implemented.

## 1. Non-Negotiable Challenge Contracts

| Requirement | Contract | Status |
| --- | --- | --- |
| Health check endpoint | `GET /api/health` (unauthenticated) → HTTP `200`, exact body `{"status":"ok"}` | **Implemented** |
| Native WebSocket endpoint | `ws://<host>:<port>/ws?matchId=<id>&since=<seq>` using `ws` library with JSON frames | **Partially Implemented** (connection & `connection.ack` only; replay & broadcast **Pending**) |
| Signup endpoint | `POST /api/auth/signup` (not `/register`) | **Pending** |
| Login endpoint | `POST /api/auth/login` | **Pending** |
| User roles | `fan`, `admin` | **Partially Implemented** (Phase 1 schema has `FAN | SCORER | ADMIN`; must align to `fan`/`admin` in Phase 2) |

## 2. Functional Requirements Matrix

| ID | Feature | Requirement Summary | Status |
| --- | --- | --- | --- |
| FR-01 | Monorepo Foundation | npm workspaces (`apps/web`, `apps/api`, `packages/shared`), TS, ESLint, Prettier | **Implemented** |
| FR-02 | Frontend Shell | Responsive dark navy/charcoal UI with green accents, branding, loading/error states, API status indicator, zero fake scores | **Implemented** |
| FR-03 | Backend Foundation | Express + TS, CORS, JSON parsing, centralized error handler, Zod env validation, Prisma singleton, graceful shutdown | **Implemented** |
| FR-04 | Database Schema | Prisma PostgreSQL schema for `User`, `Match`, `Ball` with unique `(matchId, sequenceNumber)` | **Partially Implemented** (validated & client generated; PostgreSQL migration **Pending**) |
| FR-05 | Authentication & RBAC | `POST /api/auth/signup`, `POST /api/auth/login`, password hashing, JWT auth, `fan`/`admin` guards | **Pending** |
| FR-06 | Match Management | Create/list/get matches, lifecycle transitions (`SCHEDULED` → `LIVE` → `COMPLETED`) | **Pending** |
| FR-07 | Ball Ingestion & Simulator | Persist ordered balls with increasing `sequenceNumber` per match; controlled match simulator | **Pending** |
| FR-08 | Live Scoreboard & Feed | Score totals, overs, wickets, extras, and ball-by-ball commentary UI driven by real API + WS | **Pending** |
| FR-09 | WS Broadcast & Reconnect Replay | Broadcast live balls to match subscribers; replay balls with `sequence_number > since` from PostgreSQL | **Pending** |
| FR-10 | Over-Based Predictions | Submit prediction per match/over before lock; settle outcomes when over completes | **Pending** |
| FR-11 | Leaderboard | Aggregate fan prediction points and expose ranked leaderboard | **Pending** |
| FR-12 | Realtime Fan Chat | Match-scoped realtime chat with persistence and rate limits | **Pending** |
| FR-13 | AI Chat Moderation | Screen chat messages via Gemini (with safe fallback) to block/flag abusive content | **Pending** |
| FR-14 | AI Commentary | Generate concise cricket commentary for deliveries/overs using Gemini | **Pending** |
| FR-15 | Ask the Match | Grounded Q&A endpoint answering fan questions strictly from stored match state & balls | **Pending** |

## 3. Non-Functional Requirements

| ID | Category | Requirement | Status |
| --- | --- | --- | --- |
| NFR-01 | Security | No plaintext passwords; no secrets committed; `.env` excluded by `.gitignore` | **Implemented** (baseline verified) |
| NFR-02 | Resilience | Env validation fails fast in `production`, allows Phase 1 dev without `GEMINI_API_KEY` | **Implemented** |
| NFR-03 | Data Integrity | Unique constraint `(match_id, sequence_number)` prevents duplicate/out-of-order replay | **Partially Implemented** (declared in schema; DB migration **Pending**) |
| NFR-04 | Reliability | Graceful shutdown closes WS clients, HTTP server, and Prisma client | **Implemented** |
| NFR-05 | Code Quality | Strict TypeScript, passing lint and production builds across all workspaces | **Implemented** |
