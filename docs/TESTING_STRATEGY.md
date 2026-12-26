# Testing Strategy

## 1. Current Verified Baseline (Phase 1)

Tests run using **Vitest** (`npm test` builds `@krikbuzz/shared` first, then executes workspace tests).

- **`apps/api/src/__tests__/health.test.ts` (6 tests passing):**
  - `GET /api/health` returns HTTP `200` and exact body `{"status":"ok"}`.
  - Unknown routes return structured `404` JSON.
  - Malformed JSON returns structured `400` (`INVALID_JSON`).
  - Zod env validation accepts missing `DATABASE_URL`/`GEMINI_API_KEY` in dev and rejects missing `DATABASE_URL`/`JWT_SECRET` in `production`.
  - Native `/ws?matchId=match-1&since=12` returns valid `connection.ack` envelope.
- **`apps/web/src/services/api.test.ts` (2 tests passing):**
  - Shared `HealthResponseSchema` accepts `{"status":"ok"}` and rejects invalid payloads.
- **Live smoke tests (verified in Phase 1):** Built API server `/api/health` + `/ws`, and Vite dev server HTML check.

## 2. Testing Layers for Phase 2+

| Layer | Scope | Tooling |
| --- | --- | --- |
| **Unit** | Zod schemas, score aggregation, prediction settlement math, moderation fallback rules, env parsing | Vitest |
| **API Integration** | `POST /api/auth/signup`, `POST /api/auth/login`, RBAC (`fan` vs `admin`), match/ball CRUD, predictions, chat, validation & error codes | Vitest + Supertest |
| **Database Integration** | Prisma migrations, `(matchId, sequenceNumber)` uniqueness under concurrent writes, replay ordering queries | Test PostgreSQL DB |
| **WebSocket E2E** | Raw `ws` client connecting to `/ws?matchId=<id>&since=<seq>`, verifying live delivery, disconnect, replay without gaps or duplicates | Vitest + `ws` |
| **Frontend Component** | Loading/error/empty states, auth flows, scoreboard rendering, prediction forms, chat UI | Vitest + React Testing Library (add when needed) |
| **AI Mocking** | Mock Gemini responses (ALLOW/FLAG/BLOCK, timeouts, missing key fallback) so CI stays deterministic and free | Vitest mocks |

## 3. Verification Discipline

- Run `npm run typecheck`, `npm run lint`, `npm run build`, and affected test suites after code changes.
- Do not claim database or AI integration tests passed unless actually executed against real/mocked targets as labeled.
- Documentation-only changes verify file presence, Git status, and secret hygiene without needlessly rerunning full suites.
