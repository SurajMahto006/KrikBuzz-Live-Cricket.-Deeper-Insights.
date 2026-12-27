-- DropIndex
DROP INDEX "innings_summaries_match_id_innings_idx";

-- DropIndex
DROP INDEX "innings_summaries_match_id_innings_key";

-- DropIndex
DROP INDEX "predictions_match_id_innings_over_status_idx";

-- DropIndex
DROP INDEX "predictions_user_id_match_id_innings_over_key";

-- AlterTable
ALTER TABLE "balls" ADD COLUMN "cycle_number" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "innings_summaries" ADD COLUMN "cycle_number" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "matches" ADD COLUMN "cycle_number" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "predictions" ADD COLUMN "cycle_number" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "balls_match_id_cycle_number_innings_over_ball_number_idx" ON "balls"("match_id", "cycle_number", "innings", "over", "ball_number");

-- CreateIndex
CREATE INDEX "innings_summaries_match_id_cycle_number_innings_idx" ON "innings_summaries"("match_id", "cycle_number", "innings");

-- CreateIndex
CREATE UNIQUE INDEX "innings_summaries_match_id_cycle_number_innings_key" ON "innings_summaries"("match_id", "cycle_number", "innings");

-- CreateIndex
CREATE INDEX "predictions_match_id_cycle_number_innings_over_status_idx" ON "predictions"("match_id", "cycle_number", "innings", "over", "status");

-- CreateIndex
CREATE UNIQUE INDEX "predictions_user_id_match_id_cycle_number_innings_over_key" ON "predictions"("user_id", "match_id", "cycle_number", "innings", "over");
