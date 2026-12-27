import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  MatchBallsResponseSchema,
  MatchListResponseSchema,
  WsBallMessageSchema,
  type MatchBall,
} from '@krikbuzz/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createApp } from '../app.js';
import { AppError } from '../lib/errors.js';
import {
  toMatchBall,
  type BallRow,
  type MatchRepository,
  type MatchRow,
  type RecordBallOptions,
} from '../repositories/match.repository.js';
import { DEMO_DELIVERIES, DEMO_MATCH_CONFIG } from '../services/demo-match.fixture.js';
import { createMatchService } from '../services/match.service.js';
import {
  applyDelivery,
  computeRunRate,
  formatOvers,
  type DeliveryInput,
  type MatchScoringState,
} from '../services/scoring.js';
import { createMatchSimulator } from '../services/simulator.service.js';
import { attachWebSocketServer } from '../ws/server.js';

function createInMemoryMatchRepository(overrides: Partial<MatchRow> = {}): MatchRepository & {
  matches: Map<string, MatchRow>;
  balls: BallRow[];
} {
  const now = new Date();
  const baseMatch: MatchRow = {
    id: DEMO_MATCH_CONFIG.id,
    title: DEMO_MATCH_CONFIG.title,
    teamA: DEMO_MATCH_CONFIG.teamA,
    teamB: DEMO_MATCH_CONFIG.teamB,
    venue: DEMO_MATCH_CONFIG.venue,
    format: 'T20',
    status: 'SCHEDULED',
    totalOvers: 5,
    currentInnings: 1,
    battingTeam: DEMO_MATCH_CONFIG.teamA,
    bowlingTeam: DEMO_MATCH_CONFIG.teamB,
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
    ...overrides,
  };

  const matches = new Map<string, MatchRow>([[baseMatch.id, baseMatch]]);
  const balls: BallRow[] = [];
  let ballIdCounter = 0;

  // Serialize per-match writes just like PostgreSQL SELECT ... FOR UPDATE.
  const chains = new Map<string, Promise<unknown>>();
  function runSerialized<T>(matchId: string, fn: () => Promise<T>): Promise<T> {
    const prev = chains.get(matchId) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    chains.set(matchId, next.catch(() => {}));
    return next;
  }

  return {
    matches,
    balls,
    async listMatches() {
      return Array.from(matches.values());
    },
    async findMatchById(matchId) {
      return matches.get(matchId) ?? null;
    },
    async getBallsSince(matchId, since) {
      return balls
        .filter((b) => b.matchId === matchId && b.sequenceNumber > since)
        .sort((a, b) => a.sequenceNumber - b.sequenceNumber);
    },
    async ensureDemoMatch() {
      const existing = matches.get(DEMO_MATCH_CONFIG.id);
      if (existing) return existing;
      matches.set(baseMatch.id, baseMatch);
      return baseMatch;
    },
    async recordBallAtomic(matchId: string, delivery: DeliveryInput, options: RecordBallOptions = {}) {
      return runSerialized(matchId, async () => {
        const current = matches.get(matchId);
        if (!current) {
          throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
        }
        if (
          options.expectedSimulatorCursor !== undefined &&
          current.simulatorCursor !== options.expectedSimulatorCursor
        ) {
          throw new AppError('Cursor conflict', 409, 'SIMULATOR_CURSOR_CONFLICT');
        }

        const outcome = applyDelivery(current, delivery);
        const nextSeq = current.lastSequenceNumber + 1;
        ballIdCounter += 1;

        const ball: BallRow = {
          id: `ball-${ballIdCounter}`,
          matchId: current.id,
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
        matches.set(matchId, updated);
        return { match: updated, ball };
      });
    },
    async acquireSimulatorLease(matchId, ownerId, leaseMs) {
      return runSerialized(matchId, async () => {
        const current = matches.get(matchId);
        if (!current || current.status === 'COMPLETED' || current.status === 'ABANDONED') {
          return null;
        }
        const nowTime = Date.now();
        const leaseExpired = !current.simulatorLeaseUntil || current.simulatorLeaseUntil.getTime() < nowTime;
        if (!leaseExpired && current.simulatorLeaseOwner !== ownerId) {
          return null;
        }
        const updated: MatchRow = {
          ...current,
          simulatorLeaseOwner: ownerId,
          simulatorLeaseUntil: new Date(nowTime + leaseMs),
          simulatorActive: true,
        };
        matches.set(matchId, updated);
        return updated;
      });
    },
    async releaseSimulatorLease(matchId, ownerId) {
      return runSerialized(matchId, async () => {
        const current = matches.get(matchId);
        if (!current || current.simulatorLeaseOwner !== ownerId) return;
        matches.set(matchId, {
          ...current,
          simulatorLeaseOwner: null,
          simulatorLeaseUntil: null,
          simulatorActive: false,
        });
      });
    },
    async resetCycleAtomic() {
      return null;
    },
  };
}

function makeInitialState(totalOvers = 2): MatchScoringState {
  return {
    teamA: 'India',
    teamB: 'Australia',
    totalOvers,
    status: 'SCHEDULED',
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
    resultSummary: null,
  };
}

function readJsonMessages(socket: WebSocket, count: number, timeoutMs = 4000): Promise<Record<string, unknown>[]> {
  return new Promise((resolve, reject) => {
    const messages: Record<string, unknown>[] = [];
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for ${count} messages; received ${messages.length}`));
    }, timeoutMs);

    const onMessage = (data: WebSocket.RawData) => {
      messages.push(JSON.parse(data.toString()) as Record<string, unknown>);
      if (messages.length >= count) {
        clearTimeout(timer);
        socket.off('message', onMessage);
        resolve(messages);
      }
    };

    socket.on('message', onMessage);
    socket.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

describe('Cricket scoring engine', () => {
  it('formats overs and computes run rate accurately', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(13)).toBe('2.1');
    expect(computeRunRate(18, 0)).toBe(0);
    expect(computeRunRate(12, 6)).toBe(12);
    expect(computeRunRate(10, 4)).toBe(15);
  });

  it('does not increment legal balls on wides or no-balls, while scoring extras and bat runs', () => {
    let state = makeInitialState(2);

    const wide = applyDelivery(state, {
      runsOffBat: 0,
      extras: 1,
      extraType: 'WIDE',
      isWicket: false,
    });
    expect(wide.ball.isLegal).toBe(false);
    expect(wide.ball.runs).toBe(1);
    expect(wide.ball.totalLegalBalls).toBe(0);
    expect(wide.ball.oversDisplay).toBe('0.0');
    expect(wide.ball.eventLabel).toBe('WIDE');
    state = { ...state, ...wide.nextMatchState };

    const noBallFour = applyDelivery(state, {
      runsOffBat: 4,
      extras: 1,
      extraType: 'NO_BALL',
      isWicket: false,
    });
    expect(noBallFour.ball.isLegal).toBe(false);
    expect(noBallFour.ball.isBoundary).toBe(true);
    expect(noBallFour.ball.runs).toBe(5);
    expect(noBallFour.ball.totalRuns).toBe(6);
    expect(noBallFour.ball.totalLegalBalls).toBe(0);
    expect(noBallFour.ball.oversDisplay).toBe('0.0');
    state = { ...state, ...noBallFour.nextMatchState };

    const legalSix = applyDelivery(state, {
      runsOffBat: 6,
      extras: 0,
      extraType: null,
      isWicket: false,
    });
    expect(legalSix.ball.isLegal).toBe(true);
    expect(legalSix.ball.isBoundary).toBe(true);
    expect(legalSix.ball.totalRuns).toBe(12);
    expect(legalSix.ball.totalLegalBalls).toBe(1);
    expect(legalSix.ball.oversDisplay).toBe('0.1');
    expect(legalSix.ball.runRate).toBe(72);
    expect(legalSix.ball.eventLabel).toBe('SIX');

    expect(() =>
      applyDelivery(state, { runsOffBat: 2, extras: 1, extraType: 'WIDE', isWicket: false }),
    ).toThrow(/cannot include runs off the bat/i);
  });

  it('handles boundaries, wickets, byes, innings transition, and match completion', () => {
    let state = makeInitialState(1);

    // 1-over innings 1: 4, 0, W, bye(1), 6, 1 => 12/1 in 1.0 over
    const deliveries: DeliveryInput[] = [
      { runsOffBat: 4, extras: 0, extraType: null, isWicket: false },
      { runsOffBat: 0, extras: 0, extraType: null, isWicket: false },
      { runsOffBat: 0, extras: 0, extraType: null, isWicket: true },
      { runsOffBat: 0, extras: 1, extraType: 'BYE', isWicket: false },
      { runsOffBat: 6, extras: 0, extraType: null, isWicket: false },
      { runsOffBat: 1, extras: 0, extraType: null, isWicket: false },
    ];

    let lastOutcome;
    for (const del of deliveries) {
      lastOutcome = applyDelivery(state, del);
      state = { ...state, ...lastOutcome.nextMatchState };
    }

    expect(state.status).toBe('INNINGS_BREAK');
    expect(state.firstInningsRuns).toBe(12);
    expect(state.firstInningsWickets).toBe(1);
    expect(state.target).toBe(13);

    // Innings 2 starts cleanly with teams swapped and counters reset
    const inn2b1 = applyDelivery(state, {
      runsOffBat: 6,
      extras: 0,
      extraType: null,
      isWicket: false,
    });
    expect(inn2b1.ball.innings).toBe(2);
    expect(inn2b1.ball.totalRuns).toBe(6);
    expect(inn2b1.ball.totalWickets).toBe(0);
    expect(inn2b1.nextMatchState.battingTeam).toBe('Australia');
    state = { ...state, ...inn2b1.nextMatchState };

    const inn2b2 = applyDelivery(state, {
      runsOffBat: 6,
      extras: 0,
      extraType: null,
      isWicket: false,
    });
    state = { ...state, ...inn2b2.nextMatchState };
    expect(state.status).toBe('LIVE');

    const winningBall = applyDelivery(state, {
      runsOffBat: 1,
      extras: 0,
      extraType: null,
      isWicket: false,
    });
    state = { ...state, ...winningBall.nextMatchState };
    expect(state.status).toBe('COMPLETED');
    expect(state.resultSummary).toBe('Australia won by 10 wickets');
  });
});

describe('Match repository concurrency and simulator duplicate prevention', () => {
  it('assigns strictly increasing unique sequence numbers under concurrent writes', async () => {
    const repo = createInMemoryMatchRepository();
    const service = createMatchService(repo);

    const results = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        service.recordDelivery('demo', {
          runsOffBat: idx % 2 === 0 ? 1 : 0,
          extras: 0,
          extraType: null,
          isWicket: false,
        }),
      ),
    );

    const seqs = results.map((r) => r.ball.sequenceNumber).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(new Set(seqs).size).toBe(10);
  });

  it('prevents duplicate balls across simulator restart and blocks competing simulator instances', async () => {
    const repo = createInMemoryMatchRepository();
    const service = createMatchService(repo);

    const sim1 = createMatchSimulator({
      matchId: 'demo',
      ownerId: 'sim-owner-1',
      leaseMs: 10_000,
      deliveries: DEMO_DELIVERIES,
      repository: repo,
      matchService: service,
    });

    const sim2 = createMatchSimulator({
      matchId: 'demo',
      ownerId: 'sim-owner-2',
      leaseMs: 10_000,
      deliveries: DEMO_DELIVERIES,
      repository: repo,
      matchService: service,
    });

    const b1 = await sim1.runSingleTick();
    expect(b1?.sequenceNumber).toBe(1);

    // Competing simulator cannot acquire lease while sim1 holds it
    const competingTick = await sim2.runSingleTick();
    expect(competingTick).toBeNull();
    expect(repo.balls).toHaveLength(1);

    // Stopping sim1 releases lease; sim2 restarts cleanly from cursor 1 (seq 2), no duplicates
    await sim1.stop();
    const b2 = await sim2.runSingleTick();
    expect(b2?.sequenceNumber).toBe(2);
    expect(b2?.commentary).toBe(DEMO_DELIVERIES[1]?.commentary);
    expect(repo.balls.map((b) => b.sequenceNumber)).toEqual([1, 2]);
  });
});

describe('Match REST endpoints', () => {
  it('serves GET /api/matches and GET /api/matches/:id/balls?since=<seq> in ascending order', async () => {
    const repo = createInMemoryMatchRepository();
    const service = createMatchService(repo);
    const app = createApp({ matchService: service });

    for (let i = 0; i < 4; i += 1) {
      await service.recordDelivery('demo', DEMO_DELIVERIES[i]!);
    }

    const listRes = await request(app).get('/api/matches');
    expect(listRes.status).toBe(200);
    const listParsed = MatchListResponseSchema.parse(listRes.body);
    expect(listParsed.matches).toHaveLength(1);
    expect(listParsed.matches[0]?.id).toBe('demo');
    expect(listParsed.matches[0]?.lastSequenceNumber).toBe(4);

    const ballsRes = await request(app).get('/api/matches/demo/balls?since=2');
    expect(ballsRes.status).toBe(200);
    const ballsParsed = MatchBallsResponseSchema.parse(ballsRes.body);
    expect(ballsParsed.balls.map((b) => b.sequenceNumber)).toEqual([3, 4]);

    const invalidSince = await request(app).get('/api/matches/demo/balls?since=-5');
    expect(invalidSince.status).toBe(400);
    expect(invalidSince.body.error.code).toBe('INVALID_SINCE');

    const missingMatch = await request(app).get('/api/matches/unknown-match/balls?since=0');
    expect(missingMatch.status).toBe(404);
    expect(missingMatch.body.error.code).toBe('MATCH_NOT_FOUND');
  });
});

describe('Native WebSocket broadcast, replay, and handoff correctness', () => {
  it('rejects invalid query params with error frame and close code 1008', async () => {
    const server = createServer();
    const wsHub = attachWebSocketServer(server);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;

    const result = await new Promise<{ msg: Record<string, unknown>; code: number }>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?since=abc`);
      let msg: Record<string, unknown> = {};
      ws.on('message', (data) => {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      });
      ws.on('close', (code) => resolve({ msg, code }));
    });

    expect(result.msg.type).toBe('error');
    expect(result.code).toBe(1008);

    await wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('broadcasts live balls to multiple clients and isolates a broken client', async () => {
    const repo = createInMemoryMatchRepository();
    const service = createMatchService(repo);
    const server = createServer();
    const wsHub = attachWebSocketServer(server, {
      getBallsSince: (matchId, since) => service.getBallsSince(matchId, since),
    });
    service.setBallListener((ball) => wsHub.broadcastBall(ball));

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;

    const clientA = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo`);
    const clientB = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo`);
    const clientDead = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo`);

    const [ackA, ackB, ackDead] = await Promise.all([
      readJsonMessages(clientA, 1),
      readJsonMessages(clientB, 1),
      readJsonMessages(clientDead, 1),
    ]);
    expect(ackA[0]?.type).toBe('connection.ack');
    expect(ackB[0]?.type).toBe('connection.ack');
    expect(ackDead[0]?.type).toBe('connection.ack');

    // Abruptly terminate one client before broadcasting
    clientDead.terminate();
    await new Promise((resolve) => setTimeout(resolve, 40));

    const recvA = readJsonMessages(clientA, 2);
    const recvB = readJsonMessages(clientB, 2);

    await service.recordDelivery('demo', DEMO_DELIVERIES[0]!);
    await service.recordDelivery('demo', DEMO_DELIVERIES[1]!);

    const [msgsA, msgsB] = await Promise.all([recvA, recvB]);
    expect(msgsA.map((m) => WsBallMessageSchema.parse(m).seq)).toEqual([1, 2]);
    expect(msgsB.map((m) => WsBallMessageSchema.parse(m).seq)).toEqual([1, 2]);

    // Malformed client message returns error frame without killing healthy clients
    const errPromise = readJsonMessages(clientA, 1);
    clientA.send('{not-json');
    const errMsgs = await errPromise;
    expect(errMsgs[0]?.type).toBe('error');

    clientA.close();
    clientB.close();
    await wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('replays missed balls and guarantees zero gaps or duplicates during replay/live handoff race', async () => {
    const repo = createInMemoryMatchRepository();
    const service = createMatchService(repo);

    // Pre-persist balls 1, 2, 3
    const b1 = (await service.recordDelivery('demo', DEMO_DELIVERIES[0]!)).ball;
    const b2 = (await service.recordDelivery('demo', DEMO_DELIVERIES[1]!)).ball;
    const b3 = (await service.recordDelivery('demo', DEMO_DELIVERIES[2]!)).ball;
    expect(b1.sequenceNumber).toBe(1);

    let releaseReplayQuery: (() => void) | null = null;
    const replayGate = new Promise<void>((resolve) => {
      releaseReplayQuery = resolve;
    });

    const server = createServer();
    const wsHub = attachWebSocketServer(server, {
      async getBallsSince(_matchId, since): Promise<MatchBall[]> {
        // Deliberately pause replay query so live balls arrive mid-replay!
        await replayGate;
        // Return overlapping set [2, 3] (since=1)
        return [b2, b3].filter((b) => b.sequenceNumber > since);
      },
    });
    service.setBallListener((ball) => wsHub.broadcastBall(ball));

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;

    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=1`);
    // Expect: 1 ack + balls 2, 3, 4, 5 (strictly ascending, no duplicates!)
    const incomingPromise = readJsonMessages(ws, 5);

    // Wait briefly so socket enters `replaying = true` and receives ack
    await new Promise((resolve) => setTimeout(resolve, 60));

    // Fire live balls 3 (duplicate!), 4, and 5 WHILE replay DB query is still blocked
    wsHub.broadcastBall(b3);
    await service.recordDelivery('demo', DEMO_DELIVERIES[3]!); // seq 4
    await service.recordDelivery('demo', DEMO_DELIVERIES[4]!); // seq 5

    // Now unblock replay DB query returning [b2, b3]
    releaseReplayQuery!();

    const received = await incomingPromise;
    expect(received[0]?.type).toBe('connection.ack');
    const ballSeqs = received.slice(1).map((m) => WsBallMessageSchema.parse(m).seq);
    expect(ballSeqs).toEqual([2, 3, 4, 5]);

    ws.close();
    await wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});

describe('Ball row mapper', () => {
  it('maps persisted wide/no-ball fields accurately', () => {
    const row: BallRow = {
      id: 'b-1',
      matchId: 'demo',
      sequenceNumber: 1,
      innings: 1,
      over: 0,
      ballNumber: 1,
      runs: 1,
      wickets: 0,
      extras: 1,
      extraType: 'WIDE',
      isLegal: false,
      isBoundary: false,
      isWicket: false,
      eventLabel: 'WIDE',
      totalRuns: 1,
      totalWickets: 0,
      totalLegalBalls: 0,
      oversDisplay: '0.0',
      runRate: 0,
      commentary: 'Wide ball',
      createdAt: new Date(),
    };
    const mapped = toMatchBall(row);
    expect(mapped.extraType).toBe('WIDE');
    expect(mapped.isLegal).toBe(false);
    expect(mapped.oversDisplay).toBe('0.0');
  });
});
