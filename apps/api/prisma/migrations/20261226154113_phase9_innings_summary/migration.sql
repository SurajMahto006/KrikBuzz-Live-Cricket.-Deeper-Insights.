-- CreateTable
CREATE TABLE "innings_summaries" (
    "id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "innings" INTEGER NOT NULL,
    "batting_team" TEXT NOT NULL,
    "bowling_team" TEXT NOT NULL,
    "final_runs" INTEGER NOT NULL,
    "final_wickets" INTEGER NOT NULL,
    "legal_balls" INTEGER NOT NULL,
    "overs_display" TEXT NOT NULL,
    "run_rate" DOUBLE PRECISION NOT NULL,
    "target" INTEGER,
    "result_summary" TEXT,
    "match_situation" TEXT NOT NULL,
    "headline" TEXT NOT NULL,
    "recap" TEXT NOT NULL,
    "scoring_pattern" TEXT NOT NULL,
    "key_moments" JSONB NOT NULL,
    "assessment" TEXT NOT NULL,
    "over_breakdown" JSONB NOT NULL,
    "totals" JSONB NOT NULL,
    "model" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "innings_summaries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "innings_summaries_match_id_innings_idx" ON "innings_summaries"("match_id", "innings");

-- CreateIndex
CREATE UNIQUE INDEX "innings_summaries_match_id_innings_key" ON "innings_summaries"("match_id", "innings");

-- AddForeignKey
ALTER TABLE "innings_summaries" ADD CONSTRAINT "innings_summaries_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
