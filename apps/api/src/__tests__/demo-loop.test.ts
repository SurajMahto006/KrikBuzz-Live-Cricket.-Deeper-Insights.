import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WsBallMessageSchema, type MatchBall } from '@krikbuzz/shared';
import { describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { env } from '../config/env.js';
import { AppError } from '../lib/errors.js';
import type {
  BallRow,
  MatchRepository,
  MatchRow,
  RecordBallOptions,
} from '../repositories/match.repository.js';
import { assertPredictionAllowed } from '../repositories/prediction.repository.js';
import { DEMO_MATCH_ID } from '../services/demo-match.fixture.js';
import { buildInningsSummaryContext } from '../services/innings-stats.js';
import { createInningsSummaryService } from '../services/innings-summary.service.js';
import { createMatchService } from '../services/match.service.js';
import { applyDelivery, type DeliveryInput } from '../services/scoring.js';
import { createMatchSimulator } from '../services/simulator.service.js';
import { attachWebSocketServer } from '../ws/server.js';

/** Minimal 1-over-per-side scripted fixture: 6 balls inn 1 (12 runs), 2 sixes inn 2 (13 runs target -> win). */
const SHORT_LOOP_DELIVERIES: readonly DeliveryInput[] = [
  { runsOffBat: 2, extras: 0, extraType: null, isWicket: false },
  { runsOffBat: 2, extras: 0, extraType: null, isWicket: false },
  { runsOffBat: 2, extras: 0, extraType: null, isWicket: false },
  { runsOffBat: 2, extras: 0, extraType: null, isWicket: false },
  { runsOffBat: 2, extras: 0, extraType: null, isWicket: false },
  { runsOffBat: 2, extras: 0, extraType: null, isWicket: false },
  // Innings 2 target = 13 -> two sixes + single = win on ball 9 (total 9 deliveries/cycle)
  { runsOffBat: 6, extras: 0, extraType: null, isWicket: false },
  { runsOffBat: 6, extras: 0, extraType: null, isWicket: false },
  { runsOffBat: 1, extras: 0, extraType: null, isWicket: false },
];

function createLoopMemoryRepo(matchId = DEMO_MATCH_ID) {
  const now = new Date();
  const matches = new Map<string, MatchRow>([
    [
      matchId,
      {
        id: matchId,
        title: 'Loop Test Match',
        teamA: 'India',
        teamB: 'Australia',
        venue: 'Test Ground',
        format: 'T20',
        status: 'SCHEDULED',
        totalOvers: 1,
        currentInnings: 1,
        battingTeam: 'India',
        bowlingTeam: 'Australia',
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        target: null,
        firstInningsRuns: null,
        firstInningsWickets: null,
        firstInningsLegalBalls: null,
        lastSequenceNumber: 0,
        cycleNumber: 1,
        resultSummary: null,
        simulatorActive: false,
        simulatorCursor: 0,
        simulatorLeaseOwner: null,
        simulatorLeaseUntil: null,
        startTime: now,
        createdAt: now,
        updatedAt: now,
      },
    ],
  ]);

  const balls: BallRow[] = [];
  let ballSeq = 0;
  let resetCount = 0;

  const repo: MatchRepository & {
    matches: Map<string, MatchRow>;
    balls: BallRow[];
    getResetCount: () => number;
  } = {
    matches,
    balls,
    getResetCount: () => resetCount,
    async listMatches() {
      return Array.from(matches.values());
    },
    async findMatchById(id) {
      return matches.get(id) ?? null;
    },
    async getBallsSince(id, since) {
      return balls
        .filter((b) => b.matchId === id && b.sequenceNumber > since)
        .sort((a, b) => a.sequenceNumber - b.sequenceNumber);
    },
    async ensureDemoMatch() {
      return matches.get(matchId)!;
    },
    async recordBallAtomic(id, delivery, options: RecordBallOptions = {}) {
      const current = matches.get(id);
      if (!current) throw new AppError('not found', 404, 'MATCH_NOT_FOUND');
      if (
        options.expectedSimulatorCursor !== undefined &&
        current.simulatorCursor !== options.expectedSimulatorCursor
      ) {
        throw new AppError('Cursor conflict', 409, 'SIMULATOR_CURSOR_CONFLICT');
      }
      const outcome = applyDelivery(current, delivery);
      const nextSeq = current.lastSequenceNumber + 1;
      ballSeq += 1;
      const ball: BallRow = {
        id: `ball-${ballSeq}`,
        matchId: id,
        sequenceNumber: nextSeq,
        cycleNumber: current.cycleNumber,
        ...outcome.ball,
        createdAt: new Date(),
      };
      balls.push(ball);
      const updated: MatchRow = {
        ...current,
        ...outcome.nextMatchState,
        lastSequenceNumber: nextSeq,
        simulatorActive:
          outcome.nextMatchState.status === 'COMPLETED'
            ? false
            : (options.setSimulatorActive ?? current.simulatorActive),
        simulatorCursor: options.incrementSimulatorCursor
          ? current.simulatorCursor + 1
          : current.simulatorCursor,
        updatedAt: new Date(),
      };
      matches.set(id, updated);
      return { match: updated, ball };
    },
    async acquireSimulatorLease(id, ownerId, leaseMs, options = {}) {
      const current = matches.get(id);
      if (!current) return null;
      if (current.status === 'ABANDONED') return null;
      if (!options.allowCompleted && current.status === 'COMPLETED') return null;

      const nowMs = Date.now();
      const expired = !current.simulatorLeaseUntil || current.simulatorLeaseUntil.getTime() < nowMs;
      if (!expired && current.simulatorLeaseOwner !== ownerId) return null;

      const updated: MatchRow = {
        ...current,
        simulatorLeaseOwner: ownerId,
        simulatorLeaseUntil: new Date(nowMs + leaseMs),
        simulatorActive: true,
        updatedAt: new Date(nowMs),
      };
      matches.set(id, updated);
      return updated;
    },
    async releaseSimulatorLease(id, ownerId) {
      const current = matches.get(id);
      if (!current || current.simulatorLeaseOwner !== ownerId) return;
      matches.set(id, {
        ...current,
        simulatorLeaseOwner: null,
        simulatorLeaseUntil: null,
        simulatorActive: false,
      });
    },
    async resetCycleAtomic(id, ownerId, expectedCycleNumber) {
      if (id !== DEMO_MATCH_ID) {
        throw new AppError('Only demo may reset', 400, 'INVALID_CYCLE_RESET');
      }
      const current = matches.get(id);
      if (
        !current ||
        current.simulatorLeaseOwner !== ownerId ||
        current.cycleNumber !== expectedCycleNumber ||
        current.status === 'ABANDONED'
      ) {
        return null;
      }
      resetCount += 1;
      const updated: MatchRow = {
        ...current,
        cycleNumber: current.cycleNumber + 1,
        status: 'LIVE',
        currentInnings: 1,
        battingTeam: current.teamA,
        bowlingTeam: current.teamB,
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
        updatedAt: new Date(),
      };
      matches.set(id, updated);
      return updated;
    },
  };

  return repo;
}

describe('Continuous demo simulator looping & cycle isolation', () => {
  it('completes cycle 1, waits cooldown, starts cycle 2 with monotonic seq, preserves history, and resumes on restart', async () => {
    const repo = createLoopMemoryRepo(DEMO_MATCH_ID);
    const service = createMatchService(repo);
    let clock = 1_000_000;

    const simA = createMatchSimulator({
      matchId: DEMO_MATCH_ID,
      ownerId: 'sim-a',
      deliveries: SHORT_LOOP_DELIVERIES,
      repository: repo,
      matchService: service,
      loop: true,
      postCompletionCooldownMs: 5_000,
      now: () => clock,
    });

    // Run all 9 deliveries of cycle 1
    for (let i = 0; i < SHORT_LOOP_DELIVERIES.length; i += 1) {
      const ball = await simA.runSingleTick();
      expect(ball?.cycleNumber).toBe(1);
      expect(ball?.sequenceNumber).toBe(i + 1);
    }
    expect(repo.matches.get(DEMO_MATCH_ID)?.status).toBe('COMPLETED');
    expect(repo.matches.get(DEMO_MATCH_ID)?.lastSequenceNumber).toBe(9);

    // Cooldown holds COMPLETED state briefly before rolling over
    expect(await simA.runSingleTick()).toBeNull();
    expect(repo.matches.get(DEMO_MATCH_ID)?.status).toBe('COMPLETED');
    expect(repo.getResetCount()).toBe(0);

    // Advance past cooldown -> rolls into cycle 2 with seq 10
    clock += 6_000;
    const cycle2Ball1 = await simA.runSingleTick();
    expect(cycle2Ball1?.cycleNumber).toBe(2);
    expect(cycle2Ball1?.sequenceNumber).toBe(10);
    expect(cycle2Ball1?.innings).toBe(1);
    expect(cycle2Ball1?.totalRuns).toBe(2);
    expect(repo.balls).toHaveLength(10); // zero historical deletions
    expect(repo.getResetCount()).toBe(1);

    // Competing simulator instance cannot create a duplicate reset or advance while leased
    const simB = createMatchSimulator({
      matchId: DEMO_MATCH_ID,
      ownerId: 'sim-b',
      deliveries: SHORT_LOOP_DELIVERIES,
      repository: repo,
      matchService: service,
      loop: true,
      postCompletionCooldownMs: 0,
    });
    const prevLeaseOwner = repo.matches.get(DEMO_MATCH_ID)!.simulatorLeaseOwner;
    expect(await simB.runSingleTick()).toBeNull();
    expect(repo.getResetCount()).toBe(1);
    expect(repo.matches.get(DEMO_MATCH_ID)!.simulatorLeaseOwner).toBe(prevLeaseOwner);

    // Simulate process restart during cycle 2 (stop simA, spin up fresh simC)
    await simA.stop();
    const simC = createMatchSimulator({
      matchId: DEMO_MATCH_ID,
      ownerId: 'sim-c',
      deliveries: SHORT_LOOP_DELIVERIES,
      repository: repo,
      matchService: service,
      loop: true,
      postCompletionCooldownMs: 0,
    });
    const cycle2Ball2 = await simC.runSingleTick();
    expect(cycle2Ball2?.cycleNumber).toBe(2);
    expect(cycle2Ball2?.sequenceNumber).toBe(11);
    expect(cycle2Ball2?.totalRuns).toBe(4);
    await simC.stop();
  });

  it('keeps non-demo matches permanently stopped after COMPLETED even if loop is requested', async () => {
    const repo = createLoopMemoryRepo('custom-match');
    const service = createMatchService(repo);
    const sim = createMatchSimulator({
      matchId: 'custom-match',
      deliveries: SHORT_LOOP_DELIVERIES,
      repository: repo,
      matchService: service,
      loop: true,
      postCompletionCooldownMs: 0,
    });

    for (let i = 0; i < SHORT_LOOP_DELIVERIES.length; i += 1) {
      await sim.runSingleTick();
    }
    expect(repo.matches.get('custom-match')?.status).toBe('COMPLETED');
    expect(await sim.runSingleTick()).toBeNull();
    expect(repo.getResetCount()).toBe(0);
    await expect(repo.resetCycleAtomic('custom-match', 'any', 1)).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_CYCLE_RESET',
    });
  });

  it('preserves default delivery cadence below 3 seconds', () => {
    expect(env.SIMULATOR_INTERVAL_MS).toBeLessThanOrEqual(3000);
    expect(env.SIMULATOR_INTERVAL_MS).toBe(2500);
  });

  it('replays WebSocket balls across cycle boundaries without gaps or duplicates', async () => {
    const repo = createLoopMemoryRepo(DEMO_MATCH_ID);
    const service = createMatchService(repo);
    const server = createServer();
    const hub = attachWebSocketServer(server, {
      getBallsSince: (mId, since) => service.getBallsSince(mId, since),
    });
    service.setBallListener((ball) => hub.broadcastBall(ball));

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;

    const sim = createMatchSimulator({
      matchId: DEMO_MATCH_ID,
      deliveries: SHORT_LOOP_DELIVERIES,
      repository: repo,
      matchService: service,
      loop: true,
      postCompletionCooldownMs: 0,
    });

    // Finish cycle 1 (seq 1..9) and emit 2 deliveries of cycle 2 (seq 10..11)
    for (let i = 0; i < 11; i += 1) {
      await sim.runSingleTick();
    }

    // Reconnect client from seq 7 (inside cycle 1) -> must replay 8, 9, 10, 11 in order
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=${DEMO_MATCH_ID}&since=7`);
    const received: MatchBall[] = [];
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WS replay timed out')), 4000);
      ws.on('message', (data) => {
        const parsed = JSON.parse(data.toString()) as { type: string };
        if (parsed.type === 'ball') {
          const msg = WsBallMessageSchema.parse(parsed);
          received.push(msg.payload);
          if (received.length === 4) {
            clearTimeout(timer);
            resolve();
          }
        }
      });
    });

    expect(received.map((b) => b.sequenceNumber)).toEqual([8, 9, 10, 11]);
    expect(received.map((b) => b.cycleNumber)).toEqual([1, 1, 2, 2]);

    ws.close();
    await hub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('skips Gemini summary generation for demo cycles after cycle 1 and scopes innings stats by cycle', async () => {
    const generator = vi.fn(async () => ({
      narrative: {
        headline: 'Test recap',
        recap: 'Recap body.',
        scoringPattern: 'Steady scoring.',
        keyMoments: [{ seq: 1, overLabel: '0.1', title: 'Opening ball', detail: 'Two runs.' }],
        assessment: 'Solid innings.',
      },
      model: 'mock-gemini',
    }));

    const summaryService = createInningsSummaryService({
      generator,
      repository: {
        matchExists: async () => true,
        findByMatch: async () => [],
        findByMatchAndInnings: async () => null,
        findMatchWithInningsBalls: async () => null,
        createSummary: async () => null,
        findPendingInningsTargets: async () => [],
      },
    });

    const skipped = await summaryService.generateForInnings(DEMO_MATCH_ID, 1, 2);
    expect(skipped).toBeNull();
    expect(generator).not.toHaveBeenCalled();

    // Prediction over locking allows over 0 on cycle 2 once cycle 2 starts with 0 balls
    expect(() =>
      assertPredictionAllowed({
        match: { status: 'LIVE', totalOvers: 5, currentInnings: 1, legalBalls: 0 },
        innings: 1,
        over: 0,
        hasBallInOver: false,
      }),
    ).not.toThrow();

    // buildInningsSummaryContext strictly filters by cycleNumber
    const now = new Date().toISOString();
    const makeBall = (seq: number, cycle: number, runs: number): MatchBall => ({
      id: `b-${seq}`,
      matchId: DEMO_MATCH_ID,
      sequenceNumber: seq,
      cycleNumber: cycle,
      innings: 1,
      over: 0,
      ballNumber: 1,
      runs,
      wickets: 0,
      extras: 0,
      extraType: null,
      isLegal: true,
      isBoundary: runs >= 4,
      isWicket: false,
      eventLabel: String(runs),
      totalRuns: runs,
      totalWickets: 0,
      totalLegalBalls: 1,
      oversDisplay: '0.1',
      runRate: runs * 6,
      commentary: null,
      createdAt: now,
    });

    const ctx = buildInningsSummaryContext(
      {
        id: DEMO_MATCH_ID,
        title: 'Demo',
        teamA: 'India',
        teamB: 'Australia',
        venue: null,
        format: 'T20',
        status: 'INNINGS_BREAK',
        totalOvers: 1,
        currentInnings: 1,
        battingTeam: 'India',
        bowlingTeam: 'Australia',
        runs: 6,
        wickets: 0,
        legalBalls: 1,
        oversDisplay: '0.1',
        runRate: 36,
        target: 7,
        firstInningsRuns: 6,
        firstInningsWickets: 0,
        firstInningsLegalBalls: 1,
        firstInningsOversDisplay: '0.1',
        lastSequenceNumber: 2,
        cycleNumber: 2,
        resultSummary: null,
        simulatorActive: false,
        startTime: null,
        createdAt: now,
        updatedAt: now,
      },
      1,
      [makeBall(1, 1, 2), makeBall(2, 2, 6)],
      2,
    );
    expect(ctx.finalRuns).toBe(6);
    expect(ctx.validSequenceNumbers).toEqual([2]);
  });
});
