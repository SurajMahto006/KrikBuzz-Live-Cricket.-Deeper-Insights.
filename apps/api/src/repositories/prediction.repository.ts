import type {
  LeaderboardEntry,
  PredictionBucket,
  PredictionDto,
  PredictionStatus,
} from '@krikbuzz/shared';
import { Prisma } from '@prisma/client';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  rankLeaderboard,
  scorePrediction,
  type LeaderboardAggregateRow,
} from '../services/prediction-scoring.js';

export interface PredictionRow {
  id: string;
  matchId: string;
  userId: string;
  cycleNumber: number;
  innings: number;
  over: number;
  bucket: string;
  status: PredictionStatus;
  actualRuns: number | null;
  actualBucket: string | null;
  pointsAwarded: number;
  isCorrect: boolean;
  createdAt: Date;
  settledAt: Date | null;
}

export interface SubmitPredictionData {
  matchId: string;
  userId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}

export interface PredictionRepository {
  submitPrediction(data: SubmitPredictionData): Promise<PredictionRow>;
  getLeaderboard(matchId: string): Promise<LeaderboardEntry[]>;
}

export function toPredictionDto(row: PredictionRow): PredictionDto {
  return {
    id: row.id,
    matchId: row.matchId,
    userId: row.userId,
    cycleNumber: row.cycleNumber,
    innings: row.innings,
    over: row.over,
    bucket: row.bucket as PredictionBucket,
    status: row.status,
    actualRuns: row.actualRuns,
    actualBucket: row.actualBucket as PredictionBucket | null,
    pointsAwarded: row.pointsAwarded,
    isCorrect: row.isCorrect,
    createdAt: row.createdAt.toISOString(),
    settledAt: row.settledAt ? row.settledAt.toISOString() : null,
  };
}

/**
 * Shared validation rules used by both the Prisma transaction and in-memory test repository.
 */
export function assertPredictionAllowed(params: {
  match: {
    status: string;
    totalOvers: number;
    currentInnings: number;
    legalBalls: number;
  };
  innings: number;
  over: number;
  hasBallInOver: boolean;
}): void {
  const { match, innings, over, hasBallInOver } = params;

  if (match.status === 'COMPLETED' || match.status === 'ABANDONED') {
    throw new AppError('Cannot submit predictions for a finished match', 409, 'MATCH_FINISHED');
  }
  if (over < 0 || over >= match.totalOvers) {
    throw new AppError(
      `Over must be between 0 and ${match.totalOvers - 1} for this match`,
      400,
      'INVALID_OVER',
    );
  }
  if (
    innings < match.currentInnings ||
    (innings === 1 && match.status === 'INNINGS_BREAK')
  ) {
    throw new AppError('Cannot submit predictions for a completed innings', 409, 'INNINGS_COMPLETED');
  }
  if (
    hasBallInOver ||
    (innings === match.currentInnings &&
      match.status !== 'INNINGS_BREAK' &&
      match.legalBalls > over * 6)
  ) {
    throw new AppError('Cannot submit a prediction after the over has started', 409, 'OVER_ALREADY_STARTED');
  }
}

/**
 * Settles all PENDING predictions for a completed 6-legal-ball over inside an existing
 * match-locked transaction. Conditional status='PENDING' updates guarantee exactly-once scoring.
 */
export async function settleCompletedOverPredictionsInTx(
  tx: Prisma.TransactionClient,
  matchId: string,
  cycleNumber: number,
  innings: number,
  over: number,
): Promise<number> {
  const pending = await tx.prediction.findMany({
    where: {
      matchId,
      cycleNumber,
      innings,
      over,
      status: 'PENDING',
    },
  });

  if (pending.length === 0) {
    return 0;
  }

  const overAggregate = await tx.ball.aggregate({
    where: { matchId, cycleNumber, innings, over },
    _sum: { runs: true },
  });
  const totalOverRuns = overAggregate._sum.runs ?? 0;
  const settledAt = new Date();
  let settledCount = 0;

  for (const pred of pending) {
    const scored = scorePrediction(pred.bucket as PredictionBucket, totalOverRuns);
    const updated = await tx.prediction.updateMany({
      where: { id: pred.id, status: 'PENDING' },
      data: {
        status: 'SCORED',
        actualRuns: scored.actualRuns,
        actualBucket: scored.actualBucket,
        pointsAwarded: scored.pointsAwarded,
        isCorrect: scored.isCorrect,
        settledAt,
      },
    });
    settledCount += updated.count;
  }

  return settledCount;
}

export const prismaPredictionRepository: PredictionRepository = {
  async submitPrediction(data) {
    return prisma.$transaction(
      async (tx) => {
        // Acquire the exact same match row lock as `recordBallAtomic` so submission
        // and the first delivery of an over are strictly serialized.
        await tx.$queryRaw`SELECT "id" FROM "matches" WHERE "id" = ${data.matchId} FOR UPDATE`;

        const match = await tx.match.findUnique({ where: { id: data.matchId } });
        if (!match) {
          throw new AppError(`Match not found: ${data.matchId}`, 404, 'MATCH_NOT_FOUND');
        }

        const firstBall = await tx.ball.findFirst({
          where: {
            matchId: data.matchId,
            cycleNumber: match.cycleNumber,
            innings: data.innings,
            over: data.over,
          },
          select: { id: true },
        });

        assertPredictionAllowed({
          match,
          innings: data.innings,
          over: data.over,
          hasBallInOver: Boolean(firstBall),
        });

        const duplicate = await tx.prediction.findUnique({
          where: {
            userId_matchId_cycleNumber_innings_over: {
              userId: data.userId,
              matchId: data.matchId,
              cycleNumber: match.cycleNumber,
              innings: data.innings,
              over: data.over,
            },
          },
          select: { id: true },
        });

        if (duplicate) {
          throw new AppError(
            'You have already submitted a prediction for this over',
            409,
            'PREDICTION_ALREADY_EXISTS',
          );
        }

        try {
          return await tx.prediction.create({
            data: {
              matchId: data.matchId,
              userId: data.userId,
              cycleNumber: match.cycleNumber,
              innings: data.innings,
              over: data.over,
              bucket: data.bucket,
              status: 'PENDING',
            },
          });
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            throw new AppError(
              'You have already submitted a prediction for this over',
              409,
              'PREDICTION_ALREADY_EXISTS',
            );
          }
          throw err;
        }
      },
      {
        maxWait: 10_000,
        timeout: 15_000,
      },
    );
  },

  async getLeaderboard(matchId) {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });
    if (!match) {
      throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
    }

    const predictions = await prisma.prediction.findMany({
      where: { matchId },
      select: {
        userId: true,
        cycleNumber: true,
        status: true,
        pointsAwarded: true,
        isCorrect: true,
        user: {
          select: { name: true },
        },
      },
    });

    const byUser = new Map<string, LeaderboardAggregateRow & { cycleSet: Set<number> }>();
    for (const p of predictions) {
      let entry = byUser.get(p.userId);
      if (!entry) {
        entry = {
          userId: p.userId,
          displayName: p.user.name,
          totalPoints: 0,
          correctPredictions: 0,
          totalPredictions: 0,
          cyclesPlayed: 0,
          latestCycle: p.cycleNumber,
          cycleSet: new Set<number>(),
        };
        byUser.set(p.userId, entry);
      }
      entry.totalPredictions += 1;
      entry.cycleSet.add(p.cycleNumber);
      entry.cyclesPlayed = entry.cycleSet.size;
      if (p.cycleNumber > (entry.latestCycle ?? 0)) {
        entry.latestCycle = p.cycleNumber;
      }
      if (p.status === 'SCORED') {
        entry.totalPoints += p.pointsAwarded;
        if (p.isCorrect) {
          entry.correctPredictions += 1;
        }
      }
    }

    return rankLeaderboard(
      Array.from(byUser.values()).map(({ cycleSet: _omit, ...rest }) => rest),
    );
  },
};
