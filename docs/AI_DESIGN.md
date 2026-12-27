# AI Design — Gemini Integration

## 1. Current Status

- **AI Chat Moderation (Phase 5):** **Implemented & verified.** Uses Node's built-in `fetch` against Gemini REST `generateContent` (`gemini-2.5-flash`, `x-goog-api-key` header, `4000ms` timeout, `128` max output tokens, strict JSON Zod validation, zero PII). Fails closed with HTTP `503 MODERATION_UNAVAILABLE` if `GEMINI_API_KEY` is missing or the provider errors/times out.
- **AI Ball Commentary (Phase 6):** **Implemented & verified.** Fire-and-forget async background task after ball commit (`inFlightBallIds` dedup + DB `ball_id` unique constraint), persisted before WS `type: "commentary"` broadcast, no fake fallback text on failure (`5000ms` timeout, `120` max output tokens, `<= 280` chars). Skipped for `demo` cycles `> 1` to bound repeated API usage.
- **Ask the Match (Phase 6):** **Implemented & verified.** Grounded solely in bounded match/ball/prediction/leaderboard context (no chat messages, no PII), prompt-injection hardened, fails closed with `503 AI_UNAVAILABLE` (`5000ms` timeout, `256` max output tokens, `<= 600` chars).
- **AI Match Analyst — Automated Innings Recap (Phase 9):** **Implemented & verified.** Triggered asynchronously after `INNINGS_BREAK` (innings `1`) or `COMPLETED` (innings `2`), uses backend-computed `innings-stats.ts` facts only, verifies every `keyMoments[].seq` against persisted balls, persists to `innings_summaries` (`@@unique([matchId, cycleNumber, innings])`) before broadcasting WS `type: "innings.summary"`, and recovers missing summaries on server startup. Skipped for `demo` cycles `> 1`.
- **Real Match Scorecard Insights (`GET /api/external/matches/:slug/commentary`):** **Implemented & verified.** Concise Gemini headline + insight generated strictly from verified SportScore scorecard and numeric over fields (`6000ms` timeout, `240` max output tokens), SHA-256 fingerprinted, cached in process memory (`200` entries, `30s` per-match cooldown, in-flight dedup), and never blocks scorecard rendering.

> See [AI_USAGE.md](AI_USAGE.md) for full prompt-injection protections, grounding rules, and verified live Gemini checks.

## 2. Planned AI Capabilities

### A. AI Chat Moderation
- **Trigger:** Every fan chat submission (`POST /api/matches/:matchId/chat`).
- **Behavior:** Classify message for abuse, hate speech, spam, harassment, or unsafe content before broadcast.
- **Structured output:** `{ decision: "ALLOW" | "FLAG" | "BLOCK", reason: string, confidence: number }`.
- **Fallback rule:** If `GEMINI_API_KEY` is missing or the provider times out/errors, fail safely using deterministic rule-based filtering (profanity/spam/rate-limit checks) and mark as `FLAG` or `ALLOW` with audit metadata rather than crashing chat or silently pretending AI moderation ran.

### B. AI-Generated Ball & Over Commentary
- **Trigger:** On ball ingestion / over summary (async, non-blocking to critical ball persistence and WS broadcast).
- **Grounding:** Pass structured delivery facts (`format`, `innings`, `over`, `ballNumber`, `runs`, `wickets`, `extras`, `extraType`, running score, recent 6 balls).
- **Guardrail:** Keep commentary concise, factual, and strictly consistent with the provided ball outcome. Persist generated commentary on the `Ball` row when successful; template fallback if Gemini is unavailable.

### C. Ask the Match (Grounded Q&A)
- **Trigger:** `POST /api/matches/:matchId/ask`.
- **Grounding:** Build context exclusively from persisted PostgreSQL `Match` metadata, computed scoreboard aggregates, and relevant `Ball` rows.
- **Hallucination control:** Instruct the model to refuse or explicitly state uncertainty if a requested fact (e.g., unrecorded player stats or future outcome) is absent from stored match data. Never fabricate live scores.
- **Prompt-injection safety:** Treat user questions and fan chat text strictly as untrusted data separated from system instructions.

## 3. Reliability, Security & Cost Controls

- Keep `GEMINI_API_KEY` strictly server-side (`apps/api` only; never expose to `apps/web`).
- Enforce request timeouts and bounded token limits.
- Rate-limit `Ask the Match` and chat endpoints per authenticated user.
- Cache deterministic responses (e.g., over summaries) where appropriate.
- Log provider errors without logging user secrets or raw API keys.
