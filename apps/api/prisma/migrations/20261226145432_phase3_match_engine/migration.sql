-- AlterTable
ALTER TABLE "balls" ADD COLUMN     "event_label" TEXT,
ADD COLUMN     "is_boundary" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "is_legal" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "is_wicket" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "overs_display" TEXT NOT NULL DEFAULT '0.0',
ADD COLUMN     "run_rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "total_legal_balls" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "total_runs" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "total_wickets" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "matches" ADD COLUMN     "batting_team" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "bowling_team" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "current_innings" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "first_innings_legal_balls" INTEGER,
ADD COLUMN     "first_innings_runs" INTEGER,
ADD COLUMN     "first_innings_wickets" INTEGER,
ADD COLUMN     "last_sequence_number" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "legal_balls" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "result_summary" TEXT,
ADD COLUMN     "runs" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "simulator_active" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "simulator_cursor" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "simulator_lease_owner" TEXT,
ADD COLUMN     "simulator_lease_until" TIMESTAMP(3),
ADD COLUMN     "target" INTEGER,
ADD COLUMN     "total_overs" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN     "wickets" INTEGER NOT NULL DEFAULT 0;
