import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { performance } from 'node:perf_hooks';
import { WsBallMessageSchema, type MatchBall } from '@krikbuzz/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createApp } from '../app.js';
import { signAccessToken } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import type {
  BallRow,
  MatchRepository,
  MatchRow,
  RecordBallOptions,
} from '../repositories/match.repository.js';
import { DEMO_DELIVERIES, DEMO_MATCH_CONFIG } from '../services/demo-match.fixture.js';
import { createMatchService } from '../services/match.service.js';
import { applyDelivery, type DeliveryInput } from '../services/scoring.js';
import { createMatchSimulator } from '../services/simulator.service.js';
import { attachWebSocketServer } from '../ws/server.js';

const TEST_JWT_SECRET = 'closeout-test-jwt-secret-at-least-32-chars!!';

function createMemoryMatchRepo(): MatchRepository & {
  matches: Map<string, MatchRow>;
  balls: BallRow[];
} {
  const now = new Date();
  const demo: MatchRow = {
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
  };

  const matches = new Map<string, MatchRow>([[demo.id, demo]]);
  const balls: BallRow[] = [];
  let seqId = 0;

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
      matches.set(demo.id, demo);
      return demo;
    },
    async recordBallAtomic(matchId: string, delivery: DeliveryInput, options: RecordBallOptions = {}) {
      const current = matches.get(matchId);
      if (!current) throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
      if (
        options.expectedSimulatorCursor !== undefined &&
        current.simulatorCursor !== options.expectedSimulatorCursor
      ) {
        throw new AppError('Cursor conflict', 409, 'SIMULATOR_CURSOR_CONFLICT');
      }
      const outcome = applyDelivery(current, delivery);
      const nextSeq = current.lastSequenceNumber + 1;
      seqId += 1;
      const ball: BallRow = {
        id: `b-${seqId}`,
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
    },
    async acquireSimulatorLease(matchId, ownerId, leaseMs) {
      const current = matches.get(matchId);
      if (!current || current.status === 'COMPLETED' || current.status === 'ABANDONED') return null;
      const nowMs = Date.now();
      const expired = !current.simulatorLeaseUntil || current.simulatorLeaseUntil.getTime() < nowMs;
      if (!expired && current.simulatorLeaseOwner !== ownerId) return null;
      const updated: MatchRow = {
        ...current,
        simulatorLeaseOwner: ownerId,
        simulatorLeaseUntil: new Date(nowMs + leaseMs),
        simulatorActive: true,
      };
      matches.set(matchId, updated);
      return updated;
    },
    async releaseSimulatorLease(matchId, ownerId) {
      const current = matches.get(matchId);
      if (!current || current.simulatorLeaseOwner !== ownerId) return;
      matches.set(matchId, {
        ...current,
        simulatorLeaseOwner: null,
        simulatorLeaseUntil: null,
        simulatorActive: false,
      });
    },
    async resetCycleAtomic() {
      return null;
    },
  };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx]!;
}

describe('Phase 3 closeout — POST /api/matches/:id/simulate', () => {
  it('enforces admin auth and reuses the simulator architecture cleanly', async () => {
    const repo = createMemoryMatchRepo();
    const service = createMatchService(repo);
    const app = createApp({
      matchService: service,
      matchRouterOptions: {
        repository: repo,
        deliveries: DEMO_DELIVERIES,
        jwtConfig: { secret: TEST_JWT_SECRET },
      },
    });

    const fanToken = signAccessToken(
      { id: 'fan-1', email: 'fan@example.com', role: 'fan' },
      { secret: TEST_JWT_SECRET },
    );
    const adminToken = signAccessToken(
      { id: 'admin-1', email: 'admin@example.com', role: 'admin' },
      { secret: TEST_JWT_SECRET },
    );

    const noAuth = await request(app).post('/api/matches/demo/simulate');
    expect(noAuth.status).toBe(401);
    expect(noAuth.body.error.code).toBe('AUTH_REQUIRED');

    const fanRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanRes.status).toBe(403);
    expect(fanRes.body.error.code).toBe('FORBIDDEN');

    const notFound = await request(app)
      .post('/api/matches/nonexistent-match/simulate')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(notFound.status).toBe(404);
    expect(notFound.body.error.code).toBe('MATCH_NOT_FOUND');

    const okRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(okRes.status).toBe(201);
    expect(okRes.body.ball.sequenceNumber).toBe(1);
    expect(okRes.body.match.lastSequenceNumber).toBe(1);
    // Lease must be released after HTTP tick completes
    expect(repo.matches.get('demo')?.simulatorLeaseOwner).toBeNull();

    // Busy lease returns 409 SIMULATOR_BUSY
    await repo.acquireSimulatorLease('demo', 'background-worker', 15_000);
    const busyRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(busyRes.status).toBe(409);
    expect(busyRes.body.error.code).toBe('SIMULATOR_BUSY');
  });
});

describe('Phase 3 closeout — full demo innings transition, completion, and restart safety', () => {
  it('simulates DEMO_DELIVERIES cleanly through innings 1, innings break, innings 2, and completion', async () => {
    const repo = createMemoryMatchRepo();
    const service = createMatchService(repo);
    let sim = createMatchSimulator({
      matchId: 'demo',
      ownerId: 'sim-run-1',
      deliveries: DEMO_DELIVERIES,
      repository: repo,
      matchService: service,
    });

    let inningsBreakSnapshot: MatchRow | null = null;
    let restarted = false;

    for (let step = 0; step < DEMO_DELIVERIES.length + 5; step += 1) {
      const ball = await sim.runSingleTick();
      const match = repo.matches.get('demo')!;

      if (match.status === 'INNINGS_BREAK' && !inningsBreakSnapshot) {
        inningsBreakSnapshot = { ...match };
        // Restart simulator right at innings break to verify zero duplicates across transition
        await sim.stop();
        sim = createMatchSimulator({
          matchId: 'demo',
          ownerId: 'sim-run-2',
          deliveries: DEMO_DELIVERIES,
          repository: repo,
          matchService: service,
        });
        restarted = true;
      }

      if (!ball || match.status === 'COMPLETED') {
        break;
      }
    }

    await sim.stop();
    const finalMatch = repo.matches.get('demo')!;
    const seqs = repo.balls.map((b) => b.sequenceNumber);
    const expectedSeqs = Array.from({ length: repo.balls.length }, (_, i) => i + 1);

    console.log(
      'DEMO_SIM_SUMMARY=' +
        JSON.stringify({
          deliveriesRecorded: repo.balls.length,
          scriptLength: DEMO_DELIVERIES.length,
          innings1Score: `${inningsBreakSnapshot?.firstInningsRuns}/${inningsBreakSnapshot?.firstInningsWickets} (${inningsBreakSnapshot?.firstInningsLegalBalls} legal balls)`,
          target: inningsBreakSnapshot?.target,
          finalStatus: finalMatch.status,
          finalInnings2Score: `${finalMatch.runs}/${finalMatch.wickets} (${finalMatch.legalBalls} legal balls)`,
          resultSummary: finalMatch.resultSummary,
          restartedAtInningsBreak: restarted,
        }),
    );

    expect(inningsBreakSnapshot).not.toBeNull();
    expect(inningsBreakSnapshot?.firstInningsLegalBalls).toBe(30); // 5.0 overs
    expect(restarted).toBe(true);
    expect(finalMatch.status).toBe('COMPLETED');
    expect(finalMatch.currentInnings).toBe(2);
    expect(finalMatch.resultSummary).toBeTruthy();
    expect(seqs).toEqual(expectedSeqs);
    expect(new Set(seqs).size).toBe(seqs.length);

    // Further tick after completion must NOT create duplicate or extra balls
    const afterComplete = await sim.runSingleTick();
    expect(afterComplete).toBeNull();
    expect(repo.balls.length).toBe(seqs.length);
  });
});

describe('Phase 3 closeout — 50-client WebSocket fan-out latency & handoff', () => {
  it('fans out balls to 50 simultaneous clients and reports measured latency', async () => {
    const repo = createMemoryMatchRepo();
    const service = createMatchService(repo);
    const server = createServer();
    const wsHub = attachWebSocketServer(server, {
      getBallsSince: (matchId, since) => service.getBallsSince(matchId, since),
    });
    service.setBallListener((ball) => wsHub.broadcastBall(ball));

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;

    // Seed balls 1..2 so 10 clients also exercise replay handoff during the 50-client test!
    await service.recordDelivery('demo', DEMO_DELIVERIES[0]!);
    await service.recordDelivery('demo', DEMO_DELIVERIES[1]!);

    const CLIENT_COUNT = 50;
    const REPLAY_CLIENTS = 10;
    const LIVE_BALLS = 5;

    const sendTimestamps = new Map<number, number>();
    const latenciesMs: number[] = [];
    const clientReceivedSeqs: number[][] = Array.from({ length: CLIENT_COUNT }, () => []);

    const sockets: WebSocket[] = [];
    const readyPromises: Promise<void>[] = [];
    const donePromises: Promise<void>[] = [];

    for (let i = 0; i < CLIENT_COUNT; i += 1) {
      const isReplayClient = i < REPLAY_CLIENTS;
      const expectedSeqs = isReplayClient ? [1, 2, 3, 4, 5, 6, 7] : [3, 4, 5, 6, 7];
      const url = isReplayClient
        ? `ws://127.0.0.1:${port}/ws?matchId=demo&since=0`
        : `ws://127.0.0.1:${port}/ws?matchId=demo`;

      const ws = new WebSocket(url);
      sockets.push(ws);

      let acked = false;
      readyPromises.push(
        new Promise<void>((resolve, reject) => {
          ws.once('error', reject);
          const onMsg = (raw: WebSocket.RawData) => {
            const parsed = JSON.parse(raw.toString()) as { type: string };
            if (parsed.type === 'connection.ack' && !acked) {
              acked = true;
              ws.off('message', onMsg);
              resolve();
            }
          };
          ws.on('message', onMsg);
        }),
      );

      donePromises.push(
        new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            reject(
              new Error(
                `Client ${i} timed out; got ${JSON.stringify(clientReceivedSeqs[i])}`,
              ),
            );
          }, 5000);
          ws.on('message', (raw: WebSocket.RawData) => {
            const parsed = JSON.parse(raw.toString()) as { type: string; seq?: number };
            if (parsed.type !== 'ball') return;
            const validated = WsBallMessageSchema.parse(parsed);
            const receivedAt = performance.now();
            const sentAt = sendTimestamps.get(validated.seq);
            if (sentAt !== undefined) {
              latenciesMs.push(receivedAt - sentAt);
            }
            clientReceivedSeqs[i]!.push(validated.seq);
            if (clientReceivedSeqs[i]!.length >= expectedSeqs.length) {
              clearTimeout(timer);
              resolve();
            }
          });
        }),
      );
    }

    await Promise.all(readyPromises);
    expect(wsHub.getClientCount('demo')).toBe(CLIENT_COUNT);

    // Emit 5 live balls and record precise pre-broadcast timestamp per ball
    for (let k = 0; k < LIVE_BALLS; k += 1) {
      const targetSeq = 3 + k;
      const recorded: MatchBall = (
        await new Promise<{ ball: MatchBall }>((resolve) => {
          // Stamp right before broadcast inside wrapped listener
          const prev = (ball: MatchBall) => {
            sendTimestamps.set(ball.sequenceNumber, performance.now());
            wsHub.broadcastBall(ball);
          };
          service.setBallListener(prev);
          void service.recordDelivery('demo', DEMO_DELIVERIES[2 + k]!).then(resolve);
        })
      ).ball;
      expect(recorded.sequenceNumber).toBe(targetSeq);
    }

    await Promise.all(donePromises);

    // Verify EVERY client received exact ascending sequence with zero drops/duplicates
    for (let i = 0; i < CLIENT_COUNT; i += 1) {
      const expected = i < REPLAY_CLIENTS ? [1, 2, 3, 4, 5, 6, 7] : [3, 4, 5, 6, 7];
      expect(clientReceivedSeqs[i]).toEqual(expected);
    }

    const sorted = latenciesMs.slice().sort((a, b) => a - b);
    const stats = {
      clients: CLIENT_COUNT,
      replayClients: REPLAY_CLIENTS,
      liveDeliveries: LIVE_BALLS,
      samples: sorted.length,
      minMs: Number((sorted[0] ?? 0).toFixed(3)),
      p50Ms: Number(percentile(sorted, 50).toFixed(3)),
      p95Ms: Number(percentile(sorted, 95).toFixed(3)),
      p99Ms: Number(percentile(sorted, 99).toFixed(3)),
      maxMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(3)),
    };
    console.log('WS_FANOUT_50_BENCHMARK=' + JSON.stringify(stats));
    expect(stats.maxMs).toBeLessThan(1000);

    for (const ws of sockets) ws.close();
    await wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});
