import type { LeaderboardEntry, PredictionBucket } from '@krikbuzz/shared';

export const BUCKET_ORDER: readonly PredictionBucket[] = ['0-5', '6-10', '11+'] as const;

export const EXACT_BUCKET_POINTS = 10;
export const ADJACENT_BUCKET_POINTS = 3;
export const MISS_BUCKET_POINTS = 0;

export function runsToBucket(totalRuns: number): PredictionBucket {
  if (totalRuns <= 5) return '0-5';
  if (totalRuns <= 10) return '6-10';
  return '11+';
}

export interface PredictionScoreResult {
  actualRuns: number;
  actualBucket: PredictionBucket;
  pointsAwarded: number;
  isCorrect: boolean;
}

export function scorePrediction(
  predictedBucket: PredictionBucket,
  actualOverRuns: number,
): PredictionScoreResult {
  const actualRuns = Math.max(0, Math.floor(actualOverRuns));
  const actualBucket = runsToBucket(actualRuns);
  const predictedIdx = BUCKET_ORDER.indexOf(predictedBucket);
  const actualIdx = BUCKET_ORDER.indexOf(actualBucket);
  const distance = Math.abs(predictedIdx - actualIdx);

  if (distance === 0) {
    return {
      actualRuns,
      actualBucket,
      pointsAwarded: EXACT_BUCKET_POINTS,
      isCorrect: true,
    };
  }
  if (distance === 1) {
    return {
      actualRuns,
      actualBucket,
      pointsAwarded: ADJACENT_BUCKET_POINTS,
      isCorrect: false,
    };
  }
  return {
    actualRuns,
    actualBucket,
    pointsAwarded: MISS_BUCKET_POINTS,
    isCorrect: false,
  };
}

export interface LeaderboardAggregateRow {
  userId: string;
  displayName: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  cyclesPlayed?: number;
  latestCycle?: number;
}

/**
 * Deterministic leaderboard ranking:
 *   1. totalPoints DESC
 *   2. correctPredictions DESC
 *   3. totalPredictions ASC
 *   4. displayName ASC (case-insensitive)
 *   5. userId ASC
 */
export function rankLeaderboard(rows: LeaderboardAggregateRow[]): LeaderboardEntry[] {
  const sorted = [...rows].sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.correctPredictions !== a.correctPredictions) {
      return b.correctPredictions - a.correctPredictions;
    }
    if (a.totalPredictions !== b.totalPredictions) {
      return a.totalPredictions - b.totalPredictions;
    }
    const nameCmp = a.displayName.toLowerCase().localeCompare(b.displayName.toLowerCase());
    if (nameCmp !== 0) return nameCmp;
    return a.userId.localeCompare(b.userId);
  });

  return sorted.map((row, index) => ({
    rank: index + 1,
    userId: row.userId,
    displayName: row.displayName,
    totalPoints: row.totalPoints,
    correctPredictions: row.correctPredictions,
    totalPredictions: row.totalPredictions,
    cyclesPlayed: row.cyclesPlayed ?? 1,
    latestCycle: row.latestCycle ?? 1,
  }));
}
