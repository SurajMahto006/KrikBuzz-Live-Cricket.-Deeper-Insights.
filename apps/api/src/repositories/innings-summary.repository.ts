import type {
  InningsOverStat,
  InningsSummaryDto,
  InningsSummaryKeyMoment,
  InningsTotals,
  MatchBall,
  MatchSummary,
} from '@krikbuzz/shared';
import { Prisma } from '@prisma/client';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { toMatchBall, toMatchSummary } from './match.repository.js';

export interface CreateInningsSummaryData {
  matchId: string;
  cycleNumber: number;
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  finalRuns: number;
  finalWickets: number;
  legalBalls: number;
  oversDisplay: string;
  runRate: number;
  target: number | null;
  resultSummary: string | null;
  matchSituation: string;
  headline: string;
  recap: string;
  scoringPattern: string;
  keyMoments: InningsSummaryKeyMoment[];
  assessment: string;
  overBreakdown: InningsOverStat[];
  totals: InningsTotals;
  model: string;
}

export interface PendingSummaryTarget {
  matchId: string;
  cycleNumber: number;
  innings: number;
}

export interface InningsSummaryRepository {
  findByMatch(matchId: string, cycleNumber?: number): Promise<InningsSummaryDto[]>;
  findByMatchAndInnings(
    matchId: string,
    innings: number,
    cycleNumber?: number,
  ): Promise<InningsSummaryDto | null>;
  findMatchWithInningsBalls(
    matchId: string,
    innings: number,
    cycleNumber?: number,
  ): Promise<{ match: MatchSummary; balls: MatchBall[] } | null>;
  createSummary(data: CreateInningsSummaryData): Promise<InningsSummaryDto | null>;
  findPendingInningsTargets(): Promise<PendingSummaryTarget[]>;
  matchExists(matchId: string): Promise<boolean>;
}

function toDto(row: {
  id: string;
  matchId: string;
  cycleNumber: number;
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  finalRuns: number;
  finalWickets: number;
  legalBalls: number;
  oversDisplay: string;
  runRate: number;
  target: number | null;
  resultSummary: string | null;
  matchSituation: string;
  headline: string;
  recap: string;
  scoringPattern: string;
  keyMoments: Prisma.JsonValue;
  assessment: string;
  overBreakdown: Prisma.JsonValue;
  totals: Prisma.JsonValue;
  model: string;
  createdAt: Date;
}): InningsSummaryDto {
  return {
    id: row.id,
    matchId: row.matchId,
    cycleNumber: row.cycleNumber,
    innings: row.innings,
    battingTeam: row.battingTeam,
    bowlingTeam: row.bowlingTeam,
    finalRuns: row.finalRuns,
    finalWickets: row.finalWickets,
    legalBalls: row.legalBalls,
    oversDisplay: row.oversDisplay,
    runRate: row.runRate,
    target: row.target,
    resultSummary: row.resultSummary,
    matchSituation: row.matchSituation,
    headline: row.headline,
    recap: row.recap,
    scoringPattern: row.scoringPattern,
    keyMoments: row.keyMoments as unknown as InningsSummaryKeyMoment[],
    assessment: row.assessment,
    overBreakdown: row.overBreakdown as unknown as InningsOverStat[],
    totals: row.totals as unknown as InningsTotals,
    model: row.model,
    createdAt: row.createdAt.toISOString(),
  };
}

export const prismaInningsSummaryRepository: InningsSummaryRepository = {
  async matchExists(matchId) {
    const row = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
    return Boolean(row);
  },

  async findByMatch(matchId, cycleNumber) {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true, cycleNumber: true },
    });
    if (!match) {
      throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
    }
    const targetCycle = cycleNumber ?? match.cycleNumber;
    const rows = await prisma.inningsSummary.findMany({
      where: { matchId, cycleNumber: targetCycle },
      orderBy: [{ cycleNumber: 'asc' }, { innings: 'asc' }],
    });
    return rows.map(toDto);
  },

  async findByMatchAndInnings(matchId, innings, cycleNumber = 1) {
    const row = await prisma.inningsSummary.findUnique({
      where: {
        matchId_cycleNumber_innings: { matchId, cycleNumber, innings },
      },
    });
    return row ? toDto(row) : null;
  },

  async findMatchWithInningsBalls(matchId, innings, cycleNumber) {
    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) return null;

    const targetCycle = cycleNumber ?? match.cycleNumber;
    const ballRows = await prisma.ball.findMany({
      where: { matchId, cycleNumber: targetCycle, innings },
      orderBy: { sequenceNumber: 'asc' },
    });

    return {
      match: toMatchSummary(match),
      balls: ballRows.map(toMatchBall),
    };
  },

  /**
   * Returns null on unique-constraint collision (P2002) so concurrent triggers
   * never produce duplicate recaps or duplicate broadcasts.
   */
  async createSummary(data) {
    try {
      const row = await prisma.inningsSummary.create({
        data: {
          matchId: data.matchId,
          cycleNumber: data.cycleNumber,
          innings: data.innings,
          battingTeam: data.battingTeam,
          bowlingTeam: data.bowlingTeam,
          finalRuns: data.finalRuns,
          finalWickets: data.finalWickets,
          legalBalls: data.legalBalls,
          oversDisplay: data.oversDisplay,
          runRate: data.runRate,
          target: data.target,
          resultSummary: data.resultSummary,
          matchSituation: data.matchSituation,
          headline: data.headline,
          recap: data.recap,
          scoringPattern: data.scoringPattern,
          keyMoments: data.keyMoments as unknown as Prisma.InputJsonValue,
          assessment: data.assessment,
          overBreakdown: data.overBreakdown as unknown as Prisma.InputJsonValue,
          totals: data.totals as unknown as Prisma.InputJsonValue,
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

  async findPendingInningsTargets() {
    const matches = await prisma.match.findMany({
      where: {
        status: { in: ['INNINGS_BREAK', 'COMPLETED'] },
      },
      select: {
        id: true,
        cycleNumber: true,
        status: true,
        currentInnings: true,
        inningsSummaries: {
          select: { cycleNumber: true, innings: true },
        },
      },
    });

    const targets: PendingSummaryTarget[] = [];
    for (const match of matches) {
      // Never auto-trigger Gemini summaries for looped demo cycles after cycle 1.
      if (match.id === 'demo' && match.cycleNumber > 1) {
        continue;
      }
      const existing = new Set(
        match.inningsSummaries
          .filter((s) => s.cycleNumber === match.cycleNumber)
          .map((s) => s.innings),
      );
      if (!existing.has(1)) {
        targets.push({ matchId: match.id, cycleNumber: match.cycleNumber, innings: 1 });
      }
      if (match.status === 'COMPLETED' && match.currentInnings === 2 && !existing.has(2)) {
        targets.push({ matchId: match.id, cycleNumber: match.cycleNumber, innings: 2 });
      }
    }
    return targets;
  },
};
