import type { BallCommentaryDto, MatchBall, MatchSummary } from '@krikbuzz/shared';
import { Prisma } from '@prisma/client';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { toMatchBall, toMatchSummary } from './match.repository.js';
import { prismaPredictionRepository } from './prediction.repository.js';

export interface CreateCommentaryData {
  ballId: string;
  matchId: string;
  sequenceNumber: number;
  text: string;
  model: string;
}

export interface AskMatchContext {
  match: MatchSummary;
  aggregates: {
    totalPersistedBalls: number;
    boundaries4: number;
    boundaries6: number;
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
    wicketsInnings1: number;
    wicketsInnings2: number;
  };
  recentBalls: Array<
    Pick<
      MatchBall,
      | 'sequenceNumber'
      | 'innings'
      | 'over'
      | 'ballNumber'
      | 'runs'
      | 'extras'
      | 'extraType'
      | 'isLegal'
      | 'isBoundary'
      | 'isWicket'
      | 'eventLabel'
      | 'totalRuns'
      | 'totalWickets'
      | 'oversDisplay'
      | 'runRate'
    >
  >;
  predictionCount: number;
  topLeaderboard: Array<{
    rank: number;
    displayName: string;
    totalPoints: number;
    correctPredictions: number;
    totalPredictions: number;
  }>;
}

export interface CommentaryRepository {
  findByBallId(ballId: string): Promise<BallCommentaryDto | null>;
  findMatchSummary(matchId: string): Promise<MatchSummary | null>;
  createCommentary(data: CreateCommentaryData): Promise<BallCommentaryDto | null>;
  getAskContext(matchId: string): Promise<AskMatchContext>;
}

const MAX_RECENT_BALLS_FOR_ASK = 30;
const MAX_LEADERBOARD_ENTRIES_FOR_ASK = 10;

function toDto(row: {
  id: string;
  ballId: string;
  matchId: string;
  sequenceNumber: number;
  text: string;
  model: string;
  createdAt: Date;
}): BallCommentaryDto {
  return {
    id: row.id,
    ballId: row.ballId,
    matchId: row.matchId,
    sequenceNumber: row.sequenceNumber,
    text: row.text,
    model: row.model,
    createdAt: row.createdAt.toISOString(),
  };
}

export const prismaCommentaryRepository: CommentaryRepository = {
  async findByBallId(ballId) {
    const row = await prisma.ballCommentary.findUnique({ where: { ballId } });
    return row ? toDto(row) : null;
  },

  async findMatchSummary(matchId) {
    const row = await prisma.match.findUnique({ where: { id: matchId } });
    return row ? toMatchSummary(row) : null;
  },

  /**
   * Returns null (no throw) if commentary already exists for this ball (P2002),
   * guaranteeing strictly one persisted commentary per ball.
   */
  async createCommentary(data) {
    try {
      const row = await prisma.ballCommentary.create({
        data: {
          ballId: data.ballId,
          matchId: data.matchId,
          sequenceNumber: data.sequenceNumber,
          text: data.text,
          model: data.model,
        },
      });
      return toDto(row);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return null;
      }
      throw err;
    }
  },

  /**
   * Builds a strictly bounded, authoritative match context for Ask the Match.
   * Deliberately excludes chat messages, emails, password hashes, tokens, and secrets.
   */
  async getAskContext(matchId) {
    const matchRow = await prisma.match.findUnique({ where: { id: matchId } });
    if (!matchRow) {
      throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
    }

    const activeCycle = matchRow.cycleNumber;

    const [
      recentDesc,
      totalPersistedBalls,
      boundaries4,
      boundaries6,
      wides,
      noBalls,
      byes,
      legByes,
      wicketsInnings1,
      wicketsInnings2,
      predictionCount,
      leaderboard,
    ] = await Promise.all([
      prisma.ball.findMany({
        where: { matchId, cycleNumber: activeCycle },
        orderBy: { sequenceNumber: 'desc' },
        take: MAX_RECENT_BALLS_FOR_ASK,
      }),
      prisma.ball.count({ where: { matchId, cycleNumber: activeCycle } }),
      prisma.ball.count({
        where: {
          matchId,
          cycleNumber: activeCycle,
          isBoundary: true,
          runs: { in: [4, 5] },
          OR: [{ extraType: null }, { extraType: { not: 'WIDE' } }],
        },
      }),
      prisma.ball.count({
        where: {
          matchId,
          cycleNumber: activeCycle,
          isBoundary: true,
          runs: { in: [6, 7] },
          OR: [{ extraType: null }, { extraType: { not: 'WIDE' } }],
        },
      }),
      prisma.ball.count({ where: { matchId, cycleNumber: activeCycle, extraType: 'WIDE' } }),
      prisma.ball.count({ where: { matchId, cycleNumber: activeCycle, extraType: 'NO_BALL' } }),
      prisma.ball.count({ where: { matchId, cycleNumber: activeCycle, extraType: 'BYE' } }),
      prisma.ball.count({ where: { matchId, cycleNumber: activeCycle, extraType: 'LEG_BYE' } }),
      prisma.ball.count({ where: { matchId, cycleNumber: activeCycle, innings: 1, isWicket: true } }),
      prisma.ball.count({ where: { matchId, cycleNumber: activeCycle, innings: 2, isWicket: true } }),
      prisma.prediction.count({ where: { matchId, cycleNumber: activeCycle } }),
      prismaPredictionRepository.getLeaderboard(matchId),
    ]);

    const recentBalls = recentDesc
      .reverse()
      .map(toMatchBall)
      .map((b) => ({
        sequenceNumber: b.sequenceNumber,
        innings: b.innings,
        over: b.over,
        ballNumber: b.ballNumber,
        runs: b.runs,
        extras: b.extras,
        extraType: b.extraType,
        isLegal: b.isLegal,
        isBoundary: b.isBoundary,
        isWicket: b.isWicket,
        eventLabel: b.eventLabel,
        totalRuns: b.totalRuns,
        totalWickets: b.totalWickets,
        oversDisplay: b.oversDisplay,
        runRate: b.runRate,
      }));

    return {
      match: toMatchSummary(matchRow),
      aggregates: {
        totalPersistedBalls,
        boundaries4,
        boundaries6,
        wides,
        noBalls,
        byes,
        legByes,
        wicketsInnings1,
        wicketsInnings2,
      },
      recentBalls,
      predictionCount,
      topLeaderboard: leaderboard.slice(0, MAX_LEADERBOARD_ENTRIES_FOR_ASK).map((e) => ({
        rank: e.rank,
        displayName: e.displayName,
        totalPoints: e.totalPoints,
        correctPredictions: e.correctPredictions,
        totalPredictions: e.totalPredictions,
      })),
    };
  },
};
