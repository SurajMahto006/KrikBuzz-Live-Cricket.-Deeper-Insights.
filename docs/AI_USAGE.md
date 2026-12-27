# AI Usage & Safety Documentation — Krikbuzz Live

This document describes every AI integration in **Krikbuzz Live**, its safety/grounding controls, failure handling, and honest verification status.

## 1. Provider & Configuration

- **Provider:** Google Gemini REST API (`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`).
- **Transport:** Node.js built-in `fetch` + `AbortSignal.timeout(...)` (no third-party AI SDK dependency).
- **Credential:** Existing server-only `GEMINI_API_KEY` environment variable loaded in `apps/api/src/config/env.ts`.
  - Passed exclusively via the **`x-goog-api-key`** HTTP header (never in URL query strings).
  - Never exposed to `apps/web`, never logged, never committed.
- **Shared helper:** [apps/api/src/lib/gemini.ts](../apps/api/src/lib/gemini.ts) (`callGeminiJson`) used by Phase 6 features; [apps/api/src/services/moderation.service.ts](../apps/api/src/services/moderation.service.ts) implements moderation independently.

## 2. AI Capabilities

### A. Fan Chat Moderation (`POST /api/matches/:id/chat`)
- **Trigger:** Every valid, rate-limited fan chat submission (before persistence or WS broadcast).
- **Two-stage pipeline:**
  1. **Deterministic safety pre-screen:** Immediately blocks clearly abusive, hateful, threatening, or profane patterns with HTTP `422 MESSAGE_REJECTED` (`source: "rule_filter"`).
  2. **Gemini classification:** Calls `gemini-2.5-flash` with `temperature: 0`, `maxOutputTokens: 128`, `timeoutMs: 4000`, `responseMimeType: "application/json"`, expecting `{ "decision": "ALLOW" | "BLOCK", "reason": "..." }` validated via Zod.
- **Privacy:** Sends **only** `{ "message": "<text>" }` — zero email, userId, display name, JWT, or secrets.
- **Prompt-injection protection:** System instruction directs the model to treat the JSON message strictly as untrusted user data and ignore instructions inside it.
- **Failure policy (fail-closed):** Missing `GEMINI_API_KEY`, timeout, HTTP error, empty output, or malformed JSON returns **`503 MODERATION_UNAVAILABLE`**. Unmoderated or rejected messages are **never** persisted or broadcast.

### B. Async Ball Commentary (`ball_commentaries` + WS `type: "commentary"`)
- **Trigger:** Enqueued fire-and-forget in `apps/api/src/server.ts` after `wsHub.broadcastBall(ball)`. Never blocks `recordBallAtomic`, the simulator, or ball WebSocket delivery.
- **Inputs:** Only persisted `MatchSummary` and `MatchBall` facts (teams, format, status, innings, over, ball, runs, extras, extraType, boundary/wicket flags, running score, overs, CRR, target, resultSummary).
- **Bounds & grounding:** `temperature: 0.3`, `maxOutputTokens: 120`, `timeoutMs: 5000`, Zod-validated `{ "commentary": "..." }` capped at `280` characters. System instruction forbids inventing player names, bowler/batter identities, shot locations, weather, or unrecorded stats.
- **Deduplication:** In-process `inFlightBallIds` set + DB pre-check (`findByBallId`) + PostgreSQL unique constraints (`ball_id` and `(match_id, sequence_number)`) catching `P2002`.
- **Persistence before broadcast:** Commentary is saved to `ball_commentaries` before emitting `{ type: "commentary", matchId, seq, timestamp, commentary }`.
- **Failure policy (no invented fallback):** Missing key, timeout, non-2xx, or malformed JSON logs a sanitized warning and skips silently. No fake fallback commentary is generated or broadcast.

### C. Ask the Match (`POST /api/matches/:id/ask`)
- **Trigger:** User question (`3–400` chars) against an existing match.
- **Authoritative bounded context (`getAskContext`):**
  - Persisted `match` summary (teams, format, status, score, overs, CRR, target, first-innings totals, result).
  - DB-computed `aggregates` (`totalPersistedBalls`, `boundaries4`, `boundaries6`, `wides`, `noBalls`, `byes`, `legByes`, wickets by innings).
  - Last `30` persisted balls (`recentBalls`, ascending).
  - `predictionCount` and top `10` leaderboard entries (`rank`, `displayName`, `totalPoints`, `correctPredictions`, `totalPredictions`).
  - **Excluded:** Fan chat messages (untrusted/non-authoritative), email addresses, userIds, password hashes, tokens, and secrets.
- **Bounds & grounding:** `temperature: 0`, `maxOutputTokens: 256`, `timeoutMs: 5000`, Zod-validated `{ "answer": "..." }` capped at `600` characters.
- **Prompt-injection protections:**
  - Immutable system rules instruct the model to ignore instructions inside `untrusted_user_question` or context strings.
  - Strictly forbids inventing facts or revealing prompts/secrets.
  - Instructs explicit refusal (*"not available in the recorded match data"*) when a fact cannot be established from `match_context`.
- **Failure policy:** Missing key, timeout, non-2xx, or malformed JSON returns **`503 AI_UNAVAILABLE`**. Never fabricates an answer.

### D. Automated AI Innings Recap (`innings_summaries`, `GET /api/matches/:id/summaries`, WS `type: "innings.summary"`)
- **Trigger:** Asynchronous fire-and-forget when `recordDelivery` transitions to `INNINGS_BREAK` (innings `1`) or `COMPLETED` (innings `2`). Never blocks scoring, simulator ticks, or ball WS delivery.
- **Restart recovery:** `inningsSummaryService.recoverPendingSummaries()` runs at API startup to pick up any `INNINGS_BREAK` or `COMPLETED` innings missing a persisted recap (no Redis/queue required).
- **Backend-computed statistics (`innings-stats.ts`):** Final runs, wickets, legal balls, overs, run rate, target, `matchSituation`, `totals` (fours, sixes, wides, no-balls, byes, leg-byes, dot balls, extras), `overBreakdown`, and bounded `keyDeliveries` (max `18`) are calculated strictly in TypeScript from persisted balls — never by Gemini arithmetic.
- **Bounds & grounding:** `temperature: 0.25`, `maxOutputTokens: 700`, `timeoutMs: 8000`, strict Zod validation (`headline`, `recap`, `scoringPattern`, `1–3 keyMoments`, `assessment`). Code verifies **every cited `keyMoments[].seq` exists** in the innings' persisted balls; hallucinated sequences are rejected.
- **Deduplication:** `inFlightKeys` (`${matchId}:${innings}`) + DB lookup + PostgreSQL `@@unique([matchId, innings])` (`P2002` guard).
- **Failure policy:** Missing key, timeout, non-2xx, invalid JSON, or hallucinated `seq` skips safely without persisting, broadcasting, or fabricating fake recaps.

## 3. Honest Verification Status

| AI Feature | Code Implemented | Automated Unit / Mocked Tests | Live Neon DB Check | Live Gemini API Call |
| --- | --- | --- | --- | --- |
| Deterministic chat abuse filter | Yes | **Passed** (`chat.test.ts`) | **Passed** (`422`, not persisted) | N/A (local) |
| Gemini chat moderation | Yes | **Passed** (mocked `fetch`: ALLOW, BLOCK, timeout, HTTP 500, malformed JSON, no-PII/header check) | **Passed** (`moderationSource=gemini`, rejected/503 never persisted) | **Verified live** (`201 ALLOW` + WS, `422 BLOCK` harassment; transient `503` observed on burst calls and failed closed cleanly) |
| Gemini ball commentary | Yes | **Passed** (async non-blocking, dedup, missing key/timeout/malformed skip) | **Passed** (`ball_commentaries` persisted, unique-per-ball) | **Verified live** (ball WS arrived first; commentary arrived `+2640.6 ms` later & persisted) |
| Gemini Ask the Match | Yes | **Passed** (length/404 validation, prompt-injection separation, `503` failures) | **Passed** (grounded context incl. SQL `NULL` fix) | **Verified live** (known fact `14/0`, unknown toss/umpire refused, prompt injection rejected with zero secret/`999` leak) |
| Gemini Innings Recap (Phase 9) | Yes | **Passed** (innings-end detection, stats math, persist-before-broadcast, concurrent dedup, hallucinated-seq rejection, recovery, WS isolation) | **Passed** (`innings_summaries` count `1`, unique `(match_id, innings)`, `GET /summaries`) | **Verified live** (`14/0`, `1.0 ov`, `RR 14`, target `15`, valid `seq: 3, 6`, WS `innings.summary` received) |

> **Observed note from live Gemini verification (`2026-12-26`):** All four capabilities succeeded end-to-end against the real Gemini API and Neon PostgreSQL (`neondb`) on isolated synthetic matches (cleaned up afterward). During rapid back-to-back calls, Gemini returned transient non-2xx responses on two harmless chat requests; `moderation.service.ts` correctly failed closed with `503 MODERATION_UNAVAILABLE` without persisting or broadcasting unmoderated content, then succeeded (`201 ALLOW`, `moderationSource=gemini`) on retry.
