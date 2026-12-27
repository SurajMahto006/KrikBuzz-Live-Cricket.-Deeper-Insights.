# Database Design — PostgreSQL & Prisma

Schema location: [apps/api/prisma/schema.prisma](../apps/api/prisma/schema.prisma).

## 1. Current Status

- **Target database:** Neon PostgreSQL `18.7` (`KrikBuzz` project, `neondb`, schema `public`), configured in `schema.prisma` with pooled `url = env("DATABASE_URL")` for runtime queries and direct `directUrl = env("DIRECT_URL")` for migrations.
- **Role alignment (`fan` / `admin`):** **Implemented and verified in Neon** (`CREATE TYPE "Role" AS ENUM ('fan', 'admin')`; `SCORER` removed).
- **Prisma schema validation (`prisma validate`):** **Passed**.
- **Initial PostgreSQL migration (`20261226144951_init`):** **Created and applied to Neon** via `DIRECT_URL`.
- **Phase 3 migration (`20261226145432_phase3_match_engine`):** **Created and applied to Neon** via `DIRECT_URL` (additive columns only; zero destructive DDL).
- **Phase 4 migration (`20261226150803_phase4_predictions_leaderboard`):** **Created and applied to Neon** via `DIRECT_URL` (adds `PredictionStatus` enum and `predictions` table with unique constraint `(user_id, match_id, innings, over)` and indexes).
- **Phase 5 migration (`20261226151454_phase5_fan_chat`):** **Created and applied to Neon** via `DIRECT_URL` (adds `chat_messages` table with indexes on `(match_id, created_at)` and `(user_id, created_at)`).
- **Phase 6 migration (`20261226152433_phase6_ai_commentary`):** **Created and applied to Neon** via `DIRECT_URL` (adds `ball_commentaries` table with unique `ball_id` and `(match_id, sequence_number)` constraints).
- **Phase 9 migration (`20261226154113_phase9_innings_summary`):** **Created and applied to Neon** via `DIRECT_URL` (adds `innings_summaries` table with unique `(match_id, innings)` constraint and JSONB `key_moments`, `over_breakdown`, `totals`).
- **Prisma Client generation (`prisma generate`):** **Passed** (`v6.19.3`).
- **Live Neon verification:** **Passed** (`users`, `matches`, `balls`, `_prisma_migrations`, `Role` enum `["fan", "admin"]`, unique index `balls_match_id_sequence_number_key`, concurrent `SELECT ... FOR UPDATE` sequencing `[1..5]`, wide/no-ball legal-ball invariance, and simulator DB lease locking; synthetic test records cleaned up).

## 2. Models (in `schema.prisma`)

### `Role` Enum
```prisma
enum Role {
  fan
  admin
}
```
Matches the challenge contract and `@krikbuzz/shared` `UserRoleSchema` 1:1 with zero translation mismatch.

### `User` (`users`)
- `id` (`String`, PK, `cuid()`)
- `name` (`String`)
- `email` (`String`, `@unique`) — normalized with `trim().toLowerCase()` before all reads and writes in `@krikbuzz/shared` and `auth.service.ts`. *(Consider a DB-level functional index or `citext` check if direct SQL inserts bypass the API.)*
- `passwordHash` (`password_hash`, `String` — bcrypt hash only, never plaintext)
- `role` (`Role`, `@default(fan)`)
- `createdAt` (`created_at`), `updatedAt` (`updated_at`)

### `Match` (`matches`)
- Core metadata: `id` (`String`, PK, `cuid()`), `title`, `teamA` (`team_a`), `teamB` (`team_b`), `venue` (nullable), `format` (`T20 | ODI | TEST`), `status` (`SCHEDULED | LIVE | INNINGS_BREAK | COMPLETED | ABANDONED`), `startTime` (`start_time`, nullable), `createdAt` (`created_at`), `updatedAt` (`updated_at`).
- Phase 3 match-engine state (additive with safe defaults): `totalOvers`, `currentInnings`, `battingTeam`, `bowlingTeam`, `runs`, `wickets`, `legalBalls`, `target`, `firstInningsRuns`, `firstInningsWickets`, `firstInningsLegalBalls`, `lastSequenceNumber`, `resultSummary`.
- Phase 3 simulator state & lease: `simulatorActive`, `simulatorCursor` (prevents duplicates on restart), `simulatorLeaseOwner`, `simulatorLeaseUntil` (prevents concurrent simulator instances).
- Index: `@@index([status, startTime])`

### `Ball` (`balls`)
- Core fields: `id` (`String`, PK, `cuid()`), `matchId` (`match_id`, FK → `matches.id`, `ON DELETE CASCADE`), `sequenceNumber` (`sequence_number`, `Int`), `innings`, `over`, `ballNumber` (`ball_number`), `runs`, `wickets`, `extras` (`Int`, default `0`), `extraType` (`extra_type`, nullable `String`), `commentary` (nullable `String`), `createdAt` (`created_at`).
- Phase 3 snapshot/event fields: `isLegal`, `isBoundary`, `isWicket`, `eventLabel`, `totalRuns`, `totalWickets`, `totalLegalBalls`, `oversDisplay`, `runRate`.
- **Unique constraint:** `@@unique([matchId, sequenceNumber])` — guarantees deterministic ordering and enables replay queries:
  ```sql
  SELECT * FROM balls
  WHERE match_id = $1 AND sequence_number > $2
  ORDER BY sequence_number ASC;
  ```
- Index: `@@index([matchId, innings, over, ballNumber])`

## 3. Safe Admin Provisioning

Public `POST /api/auth/signup` **always** creates users with `role = 'fan'`. There is no public admin registration or self-promotion endpoint.

To provision an `admin` account safely once PostgreSQL is running:
1. Either sign up normally as a `fan` via `POST /api/auth/signup` and promote that single verified email via direct database access (operator-only):
   ```sql
   UPDATE users SET role = 'admin', updated_at = NOW() WHERE email = 'operator@example.com';
   ```
2. Or run an operator-only script using `hashPassword()` (bcrypt) and `prisma.user.upsert` against the target environment — never hardcode plaintext admin credentials in source control or migrations.

### `Prediction` (`predictions`) — Phase 4
- `id` (`String`, PK, `cuid()`), `matchId` (`match_id`, FK → `matches.id`, `ON DELETE CASCADE`), `userId` (`user_id`, FK → `users.id`, `ON DELETE CASCADE`).
- `innings` (`Int`), `over` (`Int`, `0`-indexed matching `Ball.over`), `bucket` (`String`: `'0-5' | '6-10' | '11+'`).
- `status` (`PredictionStatus`: `PENDING | SCORED`, default `PENDING`).
- Settlement columns: `actualRuns` (`actual_runs`), `actualBucket` (`actual_bucket`), `pointsAwarded` (`points_awarded`, default `0`), `isCorrect` (`is_correct`, default `false`), `createdAt` (`created_at`), `settledAt` (`settled_at`).
- Unique constraint: `@@unique([userId, matchId, innings, over])`.
- Indexes: `@@index([matchId, innings, over, status])`, `@@index([matchId, userId])`.

### `ChatMessage` (`chat_messages`) — Phase 5
- `id` (`String`, PK, `cuid()`), `matchId` (`match_id`, FK → `matches.id`, `ON DELETE CASCADE`), `userId` (`user_id`, FK → `users.id`, `ON DELETE CASCADE`).
- `text` (`String`, only moderation-approved messages stored).
- `moderationSource` (`moderation_source`, `String`, e.g. `'gemini'`).
- `createdAt` (`created_at`).
- Indexes: `@@index([matchId, createdAt])`, `@@index([userId, createdAt])`.

### `BallCommentary` (`ball_commentaries`) — Phase 6
- `id` (`String`, PK, `cuid()`), `ballId` (`ball_id`, `@unique`, FK → `balls.id`, `ON DELETE CASCADE`), `matchId` (`match_id`, FK → `matches.id`, `ON DELETE CASCADE`).
- `sequenceNumber` (`sequence_number`, `Int`), `text` (`String`), `model` (`String`), `createdAt` (`created_at`).
- Unique constraints: `ball_id` and `@@unique([matchId, sequenceNumber])` (strictly one commentary record per ball).
- Index: `@@index([matchId, sequenceNumber])`.

### `InningsSummary` (`innings_summaries`) — Phase 9
- `id` (`String`, PK, `cuid()`), `matchId` (`match_id`, FK → `matches.id`, `ON DELETE CASCADE`), `innings` (`Int`).
- Verified team/score fields: `battingTeam`, `bowlingTeam`, `finalRuns`, `finalWickets`, `legalBalls`, `oversDisplay`, `runRate`, `target`, `resultSummary`, `matchSituation`.
- Grounded analyst fields: `headline`, `recap`, `scoringPattern`, `keyMoments` (`Json`), `assessment`, `overBreakdown` (`Json`), `totals` (`Json`), `model`, `createdAt`.
- Unique constraint: `@@unique([matchId, innings])` (strictly one recap per match innings).
- Index: `@@index([matchId, innings])`.
- **`AiInteraction` (optional)** — cache/audit log for commentary or Ask the Match if needed.

## 5. Invariants & Safety Rules

- Always allocate `sequenceNumber` inside a DB transaction per `matchId`.
- Review schema changes using `.agents/skills/database-migration-review/SKILL.md`.
- Always use `prisma migrate deploy` in production (never `prisma db push`).
