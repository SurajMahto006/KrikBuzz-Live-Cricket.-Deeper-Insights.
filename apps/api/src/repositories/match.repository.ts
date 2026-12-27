import type { ExtraType, MatchBall, MatchFormat, MatchStatus, MatchSummary } from '@krikbuzz/shared';
import type { Prisma } from '@prisma/client';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { DEMO_MATCH_CONFIG } from '../services/demo-match.fixture.js';
import { applyDelivery, BALLS_PER_OVER, formatOvers, computeRunRate, type DeliveryInput } from '../services/scoring.js';
import { settleCompletedOverPredictionsInTx } from './prediction.repository.js';

export interface MatchRow {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
  venue: string | null;
  format: MatchFormat;
  status: MatchStatus;
  totalOvers: number;
  currentInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  target: number | null;
  firstInningsRuns: number | null;
  firstInningsWickets: number | null;
  firstInningsLegalBalls: number | null;
  lastSequenceNumber: number;
  cycleNumber: number;
  resultSummary: string | null;
  simulatorActive: boolean;
  simulatorCursor: number;
  simulatorLeaseOwner: string | null;
  simulatorLeaseUntil: Date | null;
  startTime: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BallRow {
  id: string;
  matchId: string;
  sequenceNumber: number;
  cycleNumber: number;
  innings: number;
  over: number;
  ballNumber: number;
  runs: number;
  wickets: number;
  extras: number;
  extraType: string | null;
  isLegal: boolean;
  isBoundary: boolean;
  isWicket: boolean;
  eventLabel: string | null;
  totalRuns: number;
  totalWickets: number;
  totalLegalBalls: number;
  oversDisplay: string;
  runRate: number;
  commentary: string | null;
  createdAt: Date;
}

export interface RecordBallOptions {
  incrementSimulatorCursor?: boolean;
  expectedSimulatorCursor?: number;
  setSimulatorActive?: boolean;
}

export interface RecordBallResult {
  match: MatchRow;
  ball: BallRow;
}

export interface MatchRepository {
  listMatches(): Promise<MatchRow[]>;
  findMatchById(matchId: string): Promise<MatchRow | null>;
  getBallsSince(matchId: string, since: number): Promise<BallRow[]>;
  ensureDemoMatch(): Promise<MatchRow>;
  recordBallAtomic(
    matchId: string,
    delivery: DeliveryInput,
    options?: RecordBallOptions,
  ): Promise<RecordBallResult>;
  acquireSimulatorLease(
    matchId: string,
    ownerId: string,
    leaseMs: number,
    options?: { allowCompleted?: boolean },
  ): Promise<MatchRow | null>;
  releaseSimulatorLease(matchId: string, ownerId: string): Promise<void>;
  resetCycleAtomic(
    matchId: string,
    ownerId: string,
    expectedCycleNumber: number,
  ): Promise<MatchRow | null>;
}

const VALID_EXTRA_TYPES = new Set<string>(['WIDE', 'NO_BALL', 'BYE', 'LEG_BYE']);

export function toMatchSummary(row: MatchRow): MatchSummary {
  return {
    id: row.id,
    title: row.title,
    teamA: row.teamA,
    teamB: row.teamB,
    venue: row.venue,
    format: row.format,
    status: row.status,
    totalOvers: row.totalOvers,
    currentInnings: row.currentInnings,
    battingTeam: row.battingTeam || row.teamA,
    bowlingTeam: row.bowlingTeam || row.teamB,
    runs: row.runs,
    wickets: row.wickets,
    legalBalls: row.legalBalls,
    oversDisplay: formatOvers(row.legalBalls),
    runRate: computeRunRate(row.runs, row.legalBalls),
    target: row.target,
    firstInningsRuns: row.firstInningsRuns,
    firstInningsWickets: row.firstInningsWickets,
    firstInningsLegalBalls: row.firstInningsLegalBalls,
    firstInningsOversDisplay:
      row.firstInningsLegalBalls !== null ? formatOvers(row.firstInningsLegalBalls) : null,
    lastSequenceNumber: row.lastSequenceNumber,
    cycleNumber: row.cycleNumber,
    resultSummary: row.resultSummary,
    simulatorActive: row.simulatorActive,
    startTime: row.startTime ? row.startTime.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toMatchBall(row: BallRow): MatchBall {
  const extraType: ExtraType | null =
    row.extraType && VALID_EXTRA_TYPES.has(row.extraType) ? (row.extraType as ExtraType) : null;

  return {
    id: row.id,
    matchId: row.matchId,
    sequenceNumber: row.sequenceNumber,
    cycleNumber: row.cycleNumber,
    innings: row.innings,
    over: row.over,
    ballNumber: row.ballNumber,
    runs: row.runs,
    wickets: row.wickets,
    extras: row.extras,
    extraType,
    isLegal: row.isLegal,
    isBoundary: row.isBoundary,
    isWicket: row.isWicket,
    eventLabel: row.eventLabel,
    totalRuns: row.totalRuns,
    totalWickets: row.totalWickets,
    totalLegalBalls: row.totalLegalBalls,
    oversDisplay: row.oversDisplay,
    runRate: row.runRate,
    commentary: row.commentary,
    createdAt: row.createdAt.toISOString(),
  };
}

async function lockMatchRow(tx: Prisma.TransactionClient, matchId: string): Promise<MatchRow | null> {
  await tx.$queryRaw`SELECT "id" FROM "matches" WHERE "id" = ${matchId} FOR UPDATE`;
  return tx.match.findUnique({ where: { id: matchId } });
}

export const prismaMatchRepository: MatchRepository = {
  async listMatches() {
    return prisma.match.findMany({
      orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
    });
  },

  async findMatchById(matchId) {
    return prisma.match.findUnique({ where: { id: matchId } });
  },

  async getBallsSince(matchId, since) {
    return prisma.ball.findMany({
      where: {
        matchId,
        sequenceNumber: { gt: since },
      },
      orderBy: { sequenceNumber: 'asc' },
    });
  },

  async ensureDemoMatch() {
    return prisma.match.upsert({
      where: { id: DEMO_MATCH_CONFIG.id },
      update: {},
      create: {
        id: DEMO_MATCH_CONFIG.id,
        title: DEMO_MATCH_CONFIG.title,
        teamA: DEMO_MATCH_CONFIG.teamA,
        teamB: DEMO_MATCH_CONFIG.teamB,
        venue: DEMO_MATCH_CONFIG.venue,
        format: DEMO_MATCH_CONFIG.format,
        status: 'SCHEDULED',
        totalOvers: DEMO_MATCH_CONFIG.totalOvers,
        currentInnings: 1,
        battingTeam: DEMO_MATCH_CONFIG.teamA,
        bowlingTeam: DEMO_MATCH_CONFIG.teamB,
        startTime: new Date(),
      },
    });
  },

  async recordBallAtomic(matchId, delivery, options = {}) {
    return prisma.$transaction(
      async (tx) => {
        const locked = await lockMatchRow(tx, matchId);
        if (!locked) {
          throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
        }

        if (
          options.expectedSimulatorCursor !== undefined &&
          locked.simulatorCursor !== options.expectedSimulatorCursor
        ) {
          throw new AppError(
            'Simulator cursor changed concurrently; skipping duplicate delivery',
            409,
            'SIMULATOR_CURSOR_CONFLICT',
          );
        }

        const outcome = applyDelivery(locked, delivery);
        const nextSeq = locked.lastSequenceNumber + 1;

        const ball = await tx.ball.create({
          data: {
            matchId: locked.id,
            sequenceNumber: nextSeq,
            cycleNumber: locked.cycleNumber,
            innings: outcome.ball.innings,
            over: outcome.ball.over,
            ballNumber: outcome.ball.ballNumber,
            runs: outcome.ball.runs,
            wickets: outcome.ball.wickets,
            extras: outcome.ball.extras,
            extraType: outcome.ball.extraType,
            isLegal: outcome.ball.isLegal,
            isBoundary: outcome.ball.isBoundary,
            isWicket: outcome.ball.isWicket,
            eventLabel: outcome.ball.eventLabel,
            totalRuns: outcome.ball.totalRuns,
            totalWickets: outcome.ball.totalWickets,
            totalLegalBalls: outcome.ball.totalLegalBalls,
            oversDisplay: outcome.ball.oversDisplay,
            runRate: outcome.ball.runRate,
            commentary: outcome.ball.commentary,
          },
        });

        const nextSimulatorActive =
          outcome.nextMatchState.status === 'COMPLETED'
            ? false
            : (options.setSimulatorActive ?? locked.simulatorActive);

        const match = await tx.match.update({
          where: { id: locked.id },
          data: {
            status: outcome.nextMatchState.status,
            currentInnings: outcome.nextMatchState.currentInnings,
            battingTeam: outcome.nextMatchState.battingTeam,
            bowlingTeam: outcome.nextMatchState.bowlingTeam,
            runs: outcome.nextMatchState.runs,
            wickets: outcome.nextMatchState.wickets,
            legalBalls: outcome.nextMatchState.legalBalls,
            target: outcome.nextMatchState.target,
            firstInningsRuns: outcome.nextMatchState.firstInningsRuns,
            firstInningsWickets: outcome.nextMatchState.firstInningsWickets,
            firstInningsLegalBalls: outcome.nextMatchState.firstInningsLegalBalls,
            lastSequenceNumber: nextSeq,
            resultSummary: outcome.nextMatchState.resultSummary,
            simulatorActive: nextSimulatorActive,
            simulatorCursor: options.incrementSimulatorCursor
              ? locked.simulatorCursor + 1
              : locked.simulatorCursor,
          },
        });

        // Score predictions atomically ONLY when a full 6-legal-ball over completes.
        if (ball.isLegal && ball.totalLegalBalls % BALLS_PER_OVER === 0) {
          await settleCompletedOverPredictionsInTx(
            tx,
            locked.id,
            locked.cycleNumber,
            ball.innings,
            ball.over,
          );
        }

        return { match, ball };
      },
      {
        maxWait: 10_000,
        timeout: 15_000,
      },
    );
  },

  async acquireSimulatorLease(matchId, ownerId, leaseMs, options = {}) {
    const now = new Date();
    const leaseUntil = new Date(now.getTime() + leaseMs);
    const allowedStatusFilter = options.allowCompleted
      ? { not: 'ABANDONED' as const }
      : { notIn: ['COMPLETED' as const, 'ABANDONED' as const] };

    const updated = await prisma.match.updateMany({
      where: {
        id: matchId,
        status: allowedStatusFilter,
        OR: [
          { simulatorLeaseUntil: null },
          { simulatorLeaseUntil: { lt: now } },
          { simulatorLeaseOwner: ownerId },
        ],
      },
      data: {
        simulatorLeaseOwner: ownerId,
        simulatorLeaseUntil: leaseUntil,
        simulatorActive: true,
      },
    });

    if (updated.count === 0) {
      return null;
    }

    return prisma.match.findUnique({ where: { id: matchId } });
  },

  async releaseSimulatorLease(matchId, ownerId) {
    await prisma.match.updateMany({
      where: {
        id: matchId,
        simulatorLeaseOwner: ownerId,
      },
      data: {
        simulatorLeaseOwner: null,
        simulatorLeaseUntil: null,
        simulatorActive: false,
      },
    });
  },

  /**
   * Atomically starts the next cycle strictly for the `demo` match without deleting
   * historical deliveries or resetting `lastSequenceNumber`.
   */
  async resetCycleAtomic(matchId, ownerId, expectedCycleNumber) {
    if (matchId !== DEMO_MATCH_CONFIG.id) {
      throw new AppError(
        'Only the demo match may reset for a new cycle',
        400,
        'INVALID_CYCLE_RESET',
      );
    }

    return prisma.$transaction(
      async (tx) => {
        const locked = await lockMatchRow(tx, matchId);
        if (!locked) {
          return null;
        }
        if (locked.simulatorLeaseOwner !== ownerId) {
          return null;
        }
        if (locked.cycleNumber !== expectedCycleNumber) {
          return null;
        }
        if (locked.status === 'ABANDONED') {
          return null;
        }
        if (locked.status !== 'COMPLETED' && locked.simulatorCursor === 0) {
          return null;
        }

        return tx.match.update({
          where: { id: locked.id },
          data: {
            cycleNumber: locked.cycleNumber + 1,
            status: 'LIVE',
            currentInnings: 1,
            battingTeam: locked.teamA,
            bowlingTeam: locked.teamB,
            runs: 0,
            wickets: 0,
            legalBalls: 0,
            target: null,
            firstInningsRuns: null,
            firstInningsWickets: null,
            firstInningsLegalBalls: null,
            resultSummary: null,
            simulatorCursor: 0,
            simulatorActive: true,
            // Explicitly preserve lastSequenceNumber so WebSocket seq stays strictly monotonic.
          },
        });
      },
      {
        maxWait: 10_000,
        timeout: 15_000,
      },
    );
  },
};
