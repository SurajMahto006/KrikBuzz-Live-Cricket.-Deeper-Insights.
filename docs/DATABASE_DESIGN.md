# Database Design — PostgreSQL & Prisma

Schema location: [apps/api/prisma/schema.prisma](../apps/api/prisma/schema.prisma).

## 1. Current Migration Status

- **Prisma schema validation (`prisma validate`):** Passed (using temporary placeholder `DATABASE_URL`).
- **Prisma Client generation (`prisma generate`):** Passed (`v6.19.3`).
- **PostgreSQL connection & initial migration:** **Pending.** No local PostgreSQL server or `DATABASE_URL` was available during Phase 1; no `prisma/migrations/` folder exists yet.

## 2. Existing Phase 1 Models (in `schema.prisma`)

### `User` (`users`)
- `id` (`String`, PK, `cuid()`)
- `name` (`String`)
- `email` (`String`, unique)
- `passwordHash` (`password_hash`, `String` — hashed only, never plaintext)
- `role` (`Role` enum, currently `FAN | SCORER | ADMIN`, default `FAN`)
- `createdAt`, `updatedAt`

> **Action required in Phase 2:** Align `Role` enum to the required challenge roles **`fan`** and **`admin`** (remove `SCORER`, map cleanly to lowercase `fan`/`admin` at the API boundary or via `@map` / Prisma enum values) before cutting the initial production migration. See [DECISIONS.md](DECISIONS.md).

### `Match` (`matches`)
- `id` (`String`, PK, `cuid()`)
- `title`, `teamA` (`team_a`), `teamB` (`team_b`), `venue` (nullable)
- `format` (`T20 | ODI | TEST`)
- `status` (`SCHEDULED | LIVE | INNINGS_BREAK | COMPLETED | ABANDONED`)
- `startTime` (`start_time`, nullable)
- `createdAt`, `updatedAt`
- Index: `@@index([status, startTime])`

### `Ball` (`balls`)
- `id` (`String`, PK, `cuid()`)
- `matchId` (`match_id`, FK → `matches.id`, `ON DELETE CASCADE`)
- `sequenceNumber` (`sequence_number`, `Int`)
- `innings`, `over`, `ballNumber` (`ball_number`)
- `runs`, `wickets`, `extras` (`Int`, default `0`)
- `extraType` (`extra_type`, nullable `String`)
- `commentary` (nullable `String`)
- `createdAt` (`created_at`)
- **Critical unique constraint:** `@@unique([matchId, sequenceNumber])` — guarantees deterministic ordering and enables replay queries:
  ```sql
  SELECT * FROM balls
  WHERE match_id = $1 AND sequence_number > $2
  ORDER BY sequence_number ASC;
  ```
- Index: `@@index([matchId, innings, over, ballNumber])`

## 3. Planned Phase 2+ Models (Pending)

To be added via incremental Prisma migrations after Phase 1 schema baseline is applied:

- **`Prediction` (`predictions`)** — `id`, `matchId`, `userId`, `innings`, `over`, `predictionType`, `predictedValue`, `status` (`PENDING | WON | LOST | VOID`), `pointsAwarded`, `createdAt`, `settledAt`. Unique constraint on `(userId, matchId, innings, over)` to prevent duplicate submissions per over.
- **`ChatMessage` (`chat_messages`)** — `id`, `matchId`, `userId`, `body`, `moderationStatus` (`ALLOWED | FLAGGED | BLOCKED | REMOVED`), `moderationReason` (nullable), `createdAt`. Index on `(matchId, createdAt)`.
- **`AiInteraction` / Commentary cache (optional)** — Audit/cache table for generated commentary or Ask the Match latency/cost control if needed.

## 4. Invariants & Safety Rules

- Always allocate `sequenceNumber` inside a database transaction per `matchId` (or serialize per match) to prevent race-condition collisions.
- Never drop or destructively alter persisted columns without reviewing with the `database-migration-review` skill.
- Always run `prisma migrate deploy` in production, never `prisma db push`.
