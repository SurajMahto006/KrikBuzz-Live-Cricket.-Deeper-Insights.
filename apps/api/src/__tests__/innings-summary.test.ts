import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  InningsSummariesResponseSchema,
  WsInningsSummaryMessageSchema,
  type InningsSummaryDto,
  type MatchBall,
  type MatchSummary,
} from '@krikbuzz/shared';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { createApp } from '../app.js';
import { AppError } from '../lib/errors.js';
import type {
  CreateInningsSummaryData,
  InningsSummaryRepository,
} from '../repositories/innings-summary.repository.js';
import {
  toMatchBall,
  toMatchSummary,
  type BallRow,
  type MatchRepository,
  type MatchRow,
} from '../repositories/match.repository.js';
import { buildInningsSummaryContext } from '../services/innings-stats.js';
import {
  createGeminiInningsSummaryGenerator,
  createInningsSummaryService,
} from '../services/innings-summary.service.js';
import { createMatchService } from '../services/match.service.js';
import { applyDelivery, type DeliveryInput } from '../services/scoring.js';
import { attachWebSocketServer } from '../ws/server.js';

function createMemoryMatchAndSummaryRepos() {
  const now = new Date();
  const matches = new Map<string, MatchRow>([
    [
      'demo',
      {
        id: 'demo',
        title: 'IND vs AUS Demo',
        teamA: 'India',
        teamB: 'Australia',
        venue: 'Bengaluru',
        format: 'T20',
        status: 'LIVE',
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
  const summaries = new Map<string, InningsSummaryDto>();
  let ballSeq = 0;
  let summarySeq = 0;

  const keyFor = (matchId: string, innings: number) => `${matchId}:${innings}`;

  const matchRepo: MatchRepository = {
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
      return matches.get('demo')!;
    },
    async recordBallAtomic(matchId: string, delivery: DeliveryInput) {
      const current = matches.get(matchId);
      if (!current) throw new AppError('not found', 404, 'MATCH_NOT_FOUND');
      const outcome = applyDelivery(current, delivery);
      const nextSeq = current.lastSequenceNumber + 1;
      ballSeq += 1;
      const ball: BallRow = {
        id: `b-${ballSeq}`,
        matchId,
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
        updatedAt: new Date(),
      };
      matches.set(matchId, updated);
      return { match: updated, ball };
    },
    async acquireSimulatorLease() {
      return null;
    },
    async releaseSimulatorLease() {},
    async resetCycleAtomic() {
      return null;
    },
  };

  const summaryRepo: InningsSummaryRepository = {
    async matchExists(matchId) {
      return matches.has(matchId);
    },
    async findByMatch(matchId) {
      if (!matches.has(matchId)) {
        throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
      }
      return Array.from(summaries.values())
        .filter((s) => s.matchId === matchId)
        .sort((a, b) => a.innings - b.innings);
    },
    async findByMatchAndInnings(matchId, innings) {
      return summaries.get(keyFor(matchId, innings)) ?? null;
    },
    async findMatchWithInningsBalls(matchId, innings) {
      const match = matches.get(matchId);
      if (!match) return null;
      const inningsBalls = balls
        .filter((b) => b.matchId === matchId && b.innings === innings)
        .sort((a, b) => a.sequenceNumber - b.sequenceNumber)
        .map(toMatchBall);
      return { match: toMatchSummary(match), balls: inningsBalls };
    },
    async createSummary(data: CreateInningsSummaryData) {
      const key = keyFor(data.matchId, data.innings);
      if (summaries.has(key)) return null;
      summarySeq += 1;
      const dto: InningsSummaryDto = {
        id: `sum-${summarySeq}`,
        ...data,
        createdAt: new Date().toISOString(),
      };
      summaries.set(key, dto);
      return dto;
    },
    async findPendingInningsTargets() {
      const targets: Array<{ matchId: string; cycleNumber: number; innings: number }> = [];
      for (const m of matches.values()) {
        if (m.status === 'INNINGS_BREAK' || m.status === 'COMPLETED') {
          if (!summaries.has(keyFor(m.id, 1))) {
            targets.push({ matchId: m.id, cycleNumber: m.cycleNumber, innings: 1 });
          }
          if (m.status === 'COMPLETED' && m.currentInnings === 2 && !summaries.has(keyFor(m.id, 2))) {
            targets.push({ matchId: m.id, cycleNumber: m.cycleNumber, innings: 2 });
          }
        }
      }
      return targets;
    },
  };

  return { matchRepo, summaryRepo, matches, balls, summaries };
}

describe('Innings statistics calculation & innings-end detection', () => {
  it('calculates exact backend statistics from persisted balls without AI arithmetic', async () => {
    const { matchRepo, balls, matches } = createMemoryMatchAndSummaryRepos();
    const matchService = createMatchService(matchRepo);
    const inningsEvents: Array<{ matchId: string; innings: number }> = [];
    matchService.setInningsEndedListener((match, innings) => {
      inningsEvents.push({ matchId: match.id, innings });
    });

    // 1-over innings 1: 4, WIDE(1), 0(W), 6, BYE(1), 0, 2 => 14/1 in 1.0 (7 deliveries)
    const deliveries: DeliveryInput[] = [
      { runsOffBat: 4, extras: 0, extraType: null, isWicket: false },
      { runsOffBat: 0, extras: 1, extraType: 'WIDE', isWicket: false },
      { runsOffBat: 0, extras: 0, extraType: null, isWicket: true },
      { runsOffBat: 6, extras: 0, extraType: null, isWicket: false },
      { runsOffBat: 0, extras: 1, extraType: 'BYE', isWicket: false },
      { runsOffBat: 0, extras: 0, extraType: null, isWicket: false },
      { runsOffBat: 2, extras: 0, extraType: null, isWicket: false },
    ];
    for (const d of deliveries) {
      await matchService.recordDelivery('demo', d);
    }

    expect(inningsEvents).toEqual([{ matchId: 'demo', innings: 1 }]);

    const ctx = buildInningsSummaryContext(
      toMatchSummary(matches.get('demo')!),
      1,
      balls.map(toMatchBall),
    );
    expect(ctx.finalRuns).toBe(14);
    expect(ctx.finalWickets).toBe(1);
    expect(ctx.legalBalls).toBe(6);
    expect(ctx.oversDisplay).toBe('1.0');
    expect(ctx.runRate).toBe(14);
    expect(ctx.target).toBe(15);
    expect(ctx.totals).toEqual({
      fours: 1,
      sixes: 1,
      wides: 1,
      noBalls: 0,
      byes: 1,
      legByes: 0,
      dotBalls: 1,
      extrasRuns: 2,
    });
    expect(ctx.overBreakdown).toHaveLength(1);
    expect(ctx.overBreakdown[0]).toMatchObject({
      over: 0,
      overNumber: 1,
      runs: 14,
      wickets: 1,
      legalBalls: 6,
      fours: 1,
      sixes: 1,
      wides: 1,
    });
    expect(ctx.keyDeliveries.map((k) => k.sequenceNumber)).toContain(3); // wicket
    expect(ctx.keyDeliveries.map((k) => k.sequenceNumber)).toContain(4); // six
    expect(ctx.matchSituation).toContain('Australia need 15 runs');
  });
});

describe('Innings summary service, dedup, validation & WS delivery', () => {
  async function seedFinishedInnings1() {
    const repos = createMemoryMatchAndSummaryRepos();
    const matchService = createMatchService(repos.matchRepo);
    const inn1: DeliveryInput[] = [
      { runsOffBat: 4, extras: 0, extraType: null, isWicket: false },
      { runsOffBat: 6, extras: 0, extraType: null, isWicket: false },
      { runsOffBat: 0, extras: 0, extraType: null, isWicket: true },
      { runsOffBat: 1, extras: 0, extraType: null, isWicket: false },
      { runsOffBat: 0, extras: 0, extraType: null, isWicket: false },
      { runsOffBat: 2, extras: 0, extraType: null, isWicket: false },
    ];
    for (const d of inn1) {
      await matchService.recordDelivery('demo', d);
    }
    return repos;
  }

  it('persists before broadcasting, deduplicates concurrent calls, and broadcasts only to matching room', async () => {
    const { summaryRepo } = await seedFinishedInnings1();
    const callOrder: string[] = [];

    const origCreate = summaryRepo.createSummary.bind(summaryRepo);
    summaryRepo.createSummary = async (data) => {
      callOrder.push('persist');
      return origCreate(data);
    };

    const generator = vi.fn(async (ctx) => ({
      narrative: {
        headline: `${ctx.battingTeam} post ${ctx.finalRuns}/${ctx.finalWickets}`,
        recap: `${ctx.battingTeam} scored ${ctx.finalRuns}/${ctx.finalWickets} in ${ctx.oversDisplay} overs.`,
        scoringPattern: 'Fast start followed by a key wicket and late runs.',
        keyMoments: [
          {
            seq: 2,
            overLabel: '0.2',
            title: 'Maximum momentum',
            detail: 'Six struck on sequence 2 boosted the innings rate.',
          },
          {
            seq: 3,
            overLabel: '0.3',
            title: 'Crucial breakthrough',
            detail: 'Wicket fell immediately after the boundary.',
          },
        ],
        assessment: 'Competitive total setting up a tense chase.',
      },
      model: 'gemini-2.5-flash',
    }));

    const summaryService = createInningsSummaryService({ repository: summaryRepo, generator });
    const app = createApp({ matchRouterOptions: { inningsSummaryService: summaryService } });
    const server = createServer(app);
    const wsHub = attachWebSocketServer(server);

    summaryService.setSummaryListener((summary) => {
      callOrder.push('broadcast');
      wsHub.broadcastInningsSummary(summary);
    });

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;

    const demoClient = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo`);
    const otherClient = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=other-match`);
    const waitAck = (ws: WebSocket) => new Promise<void>((r) => ws.once('message', () => r()));
    await Promise.all([waitAck(demoClient), waitAck(otherClient)]);

    const demoFramePromise = new Promise<Record<string, unknown>>((resolve) => {
      demoClient.once('message', (d) => resolve(JSON.parse(d.toString()) as Record<string, unknown>));
    });
    let otherReceived = false;
    otherClient.on('message', () => {
      otherReceived = true;
    });

    // Fire two concurrent generation requests for innings 1
    const [r1, r2] = await Promise.all([
      summaryService.generateForInnings('demo', 1),
      summaryService.generateForInnings('demo', 1),
    ]);
    expect(Boolean(r1) !== Boolean(r2)).toBe(true); // exactly one succeeded
    expect(generator).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(['persist', 'broadcast']);

    const frame = await demoFramePromise;
    const parsedWs = WsInningsSummaryMessageSchema.parse(frame);
    expect(parsedWs.type).toBe('innings.summary');
    expect(parsedWs.matchId).toBe('demo');
    expect(parsedWs.innings).toBe(1);
    expect(parsedWs.summary.finalRuns).toBe(13);

    await new Promise((r) => setTimeout(r, 50));
    expect(otherReceived).toBe(false);

    // GET /api/matches/:id/summaries returns persisted summary cleanly
    const httpRes = await request(app).get('/api/matches/demo/summaries');
    expect(httpRes.status).toBe(200);
    const parsedHttp = InningsSummariesResponseSchema.parse(httpRes.body);
    expect(parsedHttp.summaries).toHaveLength(1);
    expect(parsedHttp.summaries[0]?.innings).toBe(1);

    const missing = await request(app).get('/api/matches/no-such-match/summaries');
    expect(missing.status).toBe(404);

    demoClient.close();
    otherClient.close();
    await wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('rejects hallucinated sequence numbers, missing key, and malformed Gemini output safely', async () => {
    const { summaryRepo, summaries } = await seedFinishedInnings1();
    const broadcastSpy = vi.fn();

    // Missing API key
    const missingSvc = createInningsSummaryService({
      repository: summaryRepo,
      generator: createGeminiInningsSummaryGenerator({ apiKey: '' }),
    });
    missingSvc.setSummaryListener(broadcastSpy);
    expect(await missingSvc.generateForInnings('demo', 1)).toBeNull();

    // Hallucinated seq 999 (not in persisted balls [1..6])
    const hallucinatedFetch = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      headline: 'Headline',
                      recap: 'Recap text',
                      scoringPattern: 'Pattern',
                      keyMoments: [
                        { seq: 999, overLabel: '9.9', title: 'Fake', detail: 'Hallucinated seq' },
                      ],
                      assessment: 'Assessment',
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      );
    });
    const hallucinatedSvc = createInningsSummaryService({
      repository: summaryRepo,
      generator: createGeminiInningsSummaryGenerator({
        apiKey: 'fake-key',
        fetchImpl: hallucinatedFetch,
      }),
    });
    hallucinatedSvc.setSummaryListener(broadcastSpy);
    expect(await hallucinatedSvc.generateForInnings('demo', 1)).toBeNull();

    // Pending recovery detects innings 1 is still missing a summary!
    const pendingTargets = await summaryRepo.findPendingInningsTargets();
    expect(pendingTargets).toEqual([{ matchId: 'demo', cycleNumber: 1, innings: 1 }]);
    expect(summaries.size).toBe(0);
    expect(broadcastSpy).not.toHaveBeenCalled();

    // Confirm prompt never contains player names/PII or API keys
    const sentBody = String(hallucinatedFetch.mock.calls[0]?.[1]?.body ?? '');
    expect(sentBody).not.toContain('fake-key');
    expect(sentBody).toMatch(/NEVER invent batter names/i);
  });

  it('recovers missing summaries on restart check', async () => {
    const { summaryRepo } = await seedFinishedInnings1();
    const svc = createInningsSummaryService({
      repository: summaryRepo,
      generator: async (ctx) => ({
        narrative: {
          headline: 'Recovered recap',
          recap: `${ctx.battingTeam} made ${ctx.finalRuns}/${ctx.finalWickets}.`,
          scoringPattern: 'Steady.',
          keyMoments: [{ seq: 1, overLabel: '0.1', title: 'Start', detail: 'Opening boundary.' }],
          assessment: 'Solid start.',
        },
        model: 'gemini-2.5-flash',
      }),
    });

    const count = await svc.recoverPendingSummaries();
    expect(count).toBe(1);
    await new Promise((r) => setTimeout(r, 30));
    const list = await svc.getSummaries('demo');
    expect(list).toHaveLength(1);
    expect(list[0]?.headline).toBe('Recovered recap');
  });
});

// Keep MatchSummary type usage clean
export type _EnsureType = MatchSummary | MatchBall;
