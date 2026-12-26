# Product Requirements Document (PRD) — Krikbuzz Live

## 1. Overview

**Krikbuzz Live** is a real-time cricket match centre developed for the **India AI Open Round 2** challenge. It combines deterministic live ball-by-ball streaming, reconnect replay, user predictions and leaderboards, moderated realtime fan chat, and Gemini-powered cricket intelligence.

## 2. Target Users & Roles

| Role | Description | Key Capabilities |
| --- | --- | --- |
| **fan** | Authenticated or viewing cricket fan | View live scoreboard and ball-by-ball commentary, reconnect with replay, submit over-based predictions, view leaderboard, participate in fan chat, use Ask the Match. |
| **admin** | Match operator / moderator | Manage matches and lifecycle, operate/trigger live ball ingestion or simulator, review/moderate flagged chat messages, inspect system health. |

> Role naming note: The challenge requires roles **`fan`** and **`admin`**. The current Phase 1 Prisma schema contains `FAN | SCORER | ADMIN`; reconciliation is scheduled for Phase 2 (see [DECISIONS.md](DECISIONS.md)).

## 3. Core Product Capabilities

1. **Live Scoreboard & Ball-by-Ball Commentary** — Real-time match score, overs, wickets, extras, and ordered commentary feed.
2. **Real-Time Updates & Reconnect Replay** — Native WebSocket stream at `/ws?matchId=<id>&since=<seq>` delivering ordered ball events and replaying missed balls from PostgreSQL on reconnect.
3. **Authentication & RBAC** — Account signup (`POST /api/auth/signup`), login (`POST /api/auth/login`), hashed passwords, JWT sessions, and `fan`/`admin` authorization.
4. **Match Simulator** — Controlled delivery generator (admin-only or CLI/internal service) emitting realistic sequenced ball events into PostgreSQL and broadcasting over `/ws`.
5. **Over-Based Predictions & Leaderboard** — Fans submit predictions for upcoming overs (e.g., runs bracket / wicket occurrence); resolved automatically when the over completes, updating a ranked leaderboard.
6. **Realtime Fan Chat with AI Moderation** — Live match-scoped fan chat screened for toxicity/spam/abuse via AI moderation before or upon broadcast.
7. **AI Commentary & Ask the Match** — Gemini-powered contextual ball/over commentary generation and grounded Q&A answering fan questions strictly from persisted match state.

## 4. Non-Goals (Phase 1)

Phase 1 delivers only the monorepo foundation, health check, Prisma base schema, frontend shell with API status indicator, and `/ws` connection acknowledgement skeleton. Live match feeds, auth, simulator, predictions, leaderboard, chat, and AI are intentionally deferred.

## 5. Success Criteria

- Evaluator health probe `GET /api/health` returns HTTP `200` with exact JSON `{"status":"ok"}`.
- Evaluator raw WebSocket client connects to `/ws?matchId=<id>&since=<seq>` and receives valid JSON frames with deterministic replay once implemented.
- Zero plaintext passwords or committed secrets.
- Clean dark navy/charcoal UI with restrained green accents and no fake live data.
