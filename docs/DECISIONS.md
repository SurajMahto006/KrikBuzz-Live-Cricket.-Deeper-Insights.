# Architectural & Operational Decisions (ADR Log)

## ADR-001: npm Workspaces Monorepo
- **Decision:** Use npm workspaces (`packages/shared`, `apps/api`, `apps/web`) without Turborepo/Nx.
- **Rationale:** Simple setup, single lockfile, shared Zod/TS contracts (`@krikbuzz/shared`), minimal overhead for a hackathon timeline.
- **Details:** See [ARCHITECTURE.md](../ARCHITECTURE.md#1-monorepo-layout-npm-workspaces).

## ADR-002: Native `ws` Server for `/ws`
- **Decision:** Use `ws` directly instead of Socket.IO on `/ws?matchId=<id>&since=<seq>`.
- **Rationale:** Evaluator requires raw RFC 6455 WebSocket JSON frames; Socket.IO uses incompatible Engine.IO framing.
- **Details:** See [WEBSOCKET_CONTRACT.md](WEBSOCKET_CONTRACT.md).

## ADR-003: Prisma 6 with PostgreSQL & Unique Sequence Constraint
- **Decision:** Pin `prisma` and `@prisma/client` to `^6.6.0` (resolved `6.19.3`) with standard `url = env("DATABASE_URL")` and `@@unique([matchId, sequenceNumber])` on `Ball`.
- **Rationale:** Avoids Prisma 7 driver-adapter migration friction while guaranteeing ordered, gap-free event replay.

## ADR-004: Role Enum Alignment Discrepancy (OPEN — Phase 2 Action)
- **Context:** Phase 1 committed `enum Role { FAN SCORER ADMIN }` in `apps/api/prisma/schema.prisma` and `packages/shared/src/domain.ts`.
- **Challenge Requirement:** Roles must be strictly **`fan`** and **`admin`**, and signup must be **`POST /api/auth/signup`** (not `/register`).
- **Decision:** Do **not** modify working Phase 1 code during P0 documentation recovery. Track this explicitly and align both `schema.prisma` and `@krikbuzz/shared` to `fan` / `admin` before running the initial Phase 2 migration.

## ADR-005: Conditional Production Environment Validation
- **Decision:** `apps/api/src/config/env.ts` strictly requires `DATABASE_URL` and `JWT_SECRET` in `production`, allows omitting them in `development`/`test` with a startup warning, and keeps `GEMINI_API_KEY` optional in Phase 1.
- **Rationale:** Lets Phase 1 health checks, tests, and builds run cleanly before database or AI credentials are provisioned while keeping production fail-fast.

## ADR-006: Project Brain & Workspace Skills
- **Decision:** Store Project Brain docs in `AGENTS.md` and `docs/`, and install 7 verified MIT-licensed skills from `OpenSelfHosting/skills` into `.agents/skills/`.
- **Rationale:** Antigravity natively discovers `AGENTS.md` and `.agents/skills/*/SKILL.md` with workspace priority, enabling repeatable review, debugging, migration, and security workflows.

## ADR-007: `npm audit` Findings (Read-Only Inspection, 2026-12-26)
- **Decision:** Do **not** run `npm audit fix --force` and do **not** modify dependencies during P0 documentation recovery. Review upgrades deliberately in a separate maintenance task (see `dependency-health` skill).
- **Summary (8 total: 1 moderate, 5 high, 2 critical):**
  - `zod@3.25.76` (direct, high) — memory exhaustion on oversized constrained collections (`<4.6.6`); fix requires major `zod@4.6.7`.
  - `vitest@3.2.7` (direct, critical) — pulls `tinypool@1.1.1` (critical, prototype pollution RCE gadget) and `@vitest/mocker@3.2.7` (moderate, path traversal / mock registration); dev/test-only, fix requires major `vitest@5.1.2`.
  - `prisma@6.19.3` (direct, high, devDependency) → `@prisma/config@6.19.3` (high) → `deepmerge-ts@7.1.5` (high, stack exhaustion) & `effect@3.21.0` (high, ReDoS); CLI/config dev-only, `fixAvailable: true` reported by npm (verify carefully to avoid unintended Prisma 7 breaking changes).
