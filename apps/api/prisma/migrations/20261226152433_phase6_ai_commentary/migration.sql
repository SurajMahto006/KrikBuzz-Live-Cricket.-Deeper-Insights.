-- CreateTable
CREATE TABLE "ball_commentaries" (
    "id" TEXT NOT NULL,
    "ball_id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "sequence_number" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ball_commentaries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ball_commentaries_ball_id_key" ON "ball_commentaries"("ball_id");

-- CreateIndex
CREATE INDEX "ball_commentaries_match_id_sequence_number_idx" ON "ball_commentaries"("match_id", "sequence_number");

-- CreateIndex
CREATE UNIQUE INDEX "ball_commentaries_match_id_sequence_number_key" ON "ball_commentaries"("match_id", "sequence_number");

-- AddForeignKey
ALTER TABLE "ball_commentaries" ADD CONSTRAINT "ball_commentaries_ball_id_fkey" FOREIGN KEY ("ball_id") REFERENCES "balls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ball_commentaries" ADD CONSTRAINT "ball_commentaries_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
