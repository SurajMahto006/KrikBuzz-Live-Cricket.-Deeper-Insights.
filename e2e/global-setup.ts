import crypto from 'node:crypto';
import fs from 'node:fs';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { loadApiDatabaseEnv } from './helpers/env.js';
import { SCREENSHOTS_DIR, writeRunState, type E2eRunState } from './helpers/state.js';

interface SeedBallInput {
  matchId: string;
  sequenceNumber: number;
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
}

function buildOversDisplay(legalBalls: number): string {
  const completed = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completed}.${rem}`;
}

function calcRunRate(runs: number, legalBalls: number): number {
  if (legalBalls === 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

function randomPassword(): string {
  return `E2e!${crypto.randomBytes(12).toString('hex')}`;
}

async function globalSetup(): Promise<void> {
  loadApiDatabaseEnv();
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

  const prisma = new PrismaClient();
  const runId = crypto.randomBytes(4).toString('hex');
  const emailPrefix = `e2e-${runId}-`;
  const liveMatchId = `e2e-${runId}-live`;
  const simMatchId = `e2e-${runId}-sim`;
  const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
  const apiURL = process.env.E2E_API_URL ?? 'http://localhost:4000';

  const fanPassword = randomPassword();
  const adminPassword = randomPassword();
  const peerPassword = randomPassword();

  const [fanHash, adminHash, peerHash] = await Promise.all([
    bcrypt.hash(fanPassword, 10),
    bcrypt.hash(adminPassword, 10),
    bcrypt.hash(peerPassword, 10),
  ]);

  try {
    const [fanUser, adminUser, aliceUser, rohanUser] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'E2E Fan Tester',
          email: `${emailPrefix}fan@krikbuzz.test`,
          passwordHash: fanHash,
          role: 'fan',
        },
      }),
      prisma.user.create({
        data: {
          name: 'E2E Admin Tester',
          email: `${emailPrefix}admin@krikbuzz.test`,
          passwordHash: adminHash,
          role: 'admin',
        },
      }),
      prisma.user.create({
        data: {
          name: 'Aarav Predictor',
          email: `${emailPrefix}aarav@krikbuzz.test`,
          passwordHash: peerHash,
          role: 'fan',
        },
      }),
      prisma.user.create({
        data: {
          name: 'Rohan Calls',
          email: `${emailPrefix}rohan@krikbuzz.test`,
          passwordHash: peerHash,
          role: 'fan',
        },
      }),
    ]);

    // Isolated Match 1: Active 2nd-innings chase (3-over match) with realistic balls, summary & leaderboard
    await prisma.match.create({
      data: {
        id: liveMatchId,
        title: 'MUM vs BEN — E2E Test Match (3 Overs)',
        teamA: 'Mumbai',
        teamB: 'Bengaluru',
        venue: 'Wankhede Stadium (E2E)',
        format: 'T20',
        status: 'LIVE',
        totalOvers: 3,
        currentInnings: 2,
        battingTeam: 'Bengaluru',
        bowlingTeam: 'Mumbai',
        runs: 15,
        wickets: 0,
        legalBalls: 8,
        target: 29,
        firstInningsRuns: 28,
        firstInningsWickets: 1,
        firstInningsLegalBalls: 18,
        lastSequenceNumber: 27,
        simulatorActive: false,
      },
    });

    // Seed Innings 1 (3 overs = 18 legal balls, 28/1)
    const inn1Deliveries = [
      // Over 0 (9 runs, 0 wkts -> bucket 6-10)
      { runs: 1, wickets: 0, extras: 0, extraType: null, commentary: 'Single worked into mid-wicket.' },
      { runs: 0, wickets: 0, extras: 0, extraType: null, commentary: 'Tight length ball, dot.' },
      { runs: 4, wickets: 0, extras: 0, extraType: null, commentary: 'FOUR! Crisp drive through extra cover.' },
      { runs: 2, wickets: 0, extras: 0, extraType: null, commentary: 'Pushed past mid-off for two.' },
      { runs: 0, wickets: 0, extras: 0, extraType: null, commentary: 'Well directed yorker, dug out.' },
      { runs: 2, wickets: 0, extras: 0, extraType: null, commentary: 'Clipped cleanly to deep square leg.' },
      // Over 1 (12 runs, 1 wkt -> bucket 11+)
      { runs: 6, wickets: 0, extras: 0, extraType: null, commentary: 'SIX! Launched over deep mid-wicket.' },
      { runs: 0, wickets: 1, extras: 0, extraType: null, commentary: 'WICKET! Lofted straight to long-off.' },
      { runs: 1, wickets: 0, extras: 0, extraType: null, commentary: 'Off the mark with a quick single.' },
      { runs: 4, wickets: 0, extras: 0, extraType: null, commentary: 'FOUR! Pulled sharply behind square.' },
      { runs: 0, wickets: 0, extras: 0, extraType: null, commentary: 'Beats the outside edge on a good line.' },
      { runs: 1, wickets: 0, extras: 0, extraType: null, commentary: 'Rotated to deep cover.' },
      // Over 2 (7 runs, 0 wkts -> bucket 6-10)
      { runs: 1, wickets: 0, extras: 0, extraType: null, commentary: 'Tucked gently to fine leg.' },
      { runs: 0, wickets: 0, extras: 0, extraType: null, commentary: 'Slower cutter deceives the shot.' },
      { runs: 2, wickets: 0, extras: 0, extraType: null, commentary: 'Driven firmly into the gap for two.' },
      { runs: 1, wickets: 0, extras: 0, extraType: null, commentary: 'Nudged to long-on for one.' },
      { runs: 2, wickets: 0, extras: 0, extraType: null, commentary: 'Scampered pair down to third man.' },
      { runs: 1, wickets: 0, extras: 0, extraType: null, commentary: 'Closes out the innings with a single.' },
    ];

    const balls: SeedBallInput[] = [];
    let seq = 0;
    let totalRuns = 0;
    let totalWickets = 0;
    let totalLegal = 0;

    inn1Deliveries.forEach((d, idx) => {
      seq += 1;
      const over = Math.floor(idx / 6);
      const ballNumber = (idx % 6) + 1;
      totalRuns += d.runs + d.extras;
      totalWickets += d.wickets;
      totalLegal += 1;
      balls.push({
        matchId: liveMatchId,
        sequenceNumber: seq,
        innings: 1,
        over,
        ballNumber,
        runs: d.runs,
        wickets: d.wickets,
        extras: d.extras,
        extraType: d.extraType,
        isLegal: true,
        isBoundary: d.runs === 4 || d.runs === 6,
        isWicket: d.wickets > 0,
        eventLabel: d.wickets > 0 ? 'W' : String(d.runs),
        totalRuns,
        totalWickets,
        totalLegalBalls: totalLegal,
        oversDisplay: buildOversDisplay(totalLegal),
        runRate: calcRunRate(totalRuns, totalLegal),
        commentary: d.commentary,
      });
    });

    // Seed Innings 2 (Over 0 complete: 6 legal + 1 wide = 11/0; Over 1 in progress: 1.1, 1.2 -> 15/0)
    const inn2Deliveries: Array<{
      over: number;
      ballNumber: number;
      runs: number;
      extras: number;
      extraType: string | null;
      isLegal: boolean;
      eventLabel: string;
      commentary: string;
    }> = [
      { over: 0, ballNumber: 1, runs: 4, extras: 0, extraType: null, isLegal: true, eventLabel: '4', commentary: 'FOUR! Confident opening drive to the fence.' },
      { over: 0, ballNumber: 2, runs: 1, extras: 0, extraType: null, isLegal: true, eventLabel: '1', commentary: 'Steered behind point for one.' },
      { over: 0, ballNumber: 2, runs: 0, extras: 1, extraType: 'WIDE', isLegal: false, eventLabel: 'Wd', commentary: 'Wide down leg side, extra run.' },
      { over: 0, ballNumber: 3, runs: 0, extras: 0, extraType: null, isLegal: true, eventLabel: '0', commentary: 'Solid defense on off stump.' },
      { over: 0, ballNumber: 4, runs: 2, extras: 0, extraType: null, isLegal: true, eventLabel: '2', commentary: 'Flicked through square leg for two.' },
      { over: 0, ballNumber: 5, runs: 1, extras: 0, extraType: null, isLegal: true, eventLabel: '1', commentary: 'Quick single into deep mid-wicket.' },
      { over: 0, ballNumber: 6, runs: 2, extras: 0, extraType: null, isLegal: true, eventLabel: '2', commentary: 'Driven through cover to finish Over 1.' },
      { over: 1, ballNumber: 1, runs: 0, extras: 0, extraType: null, isLegal: true, eventLabel: '0', commentary: 'Sharp bounce outside off, dot ball.' },
      { over: 1, ballNumber: 2, runs: 4, extras: 0, extraType: null, isLegal: true, eventLabel: '4', commentary: 'FOUR! Whipped cleanly past mid-on.' },
    ];

    totalRuns = 0;
    totalWickets = 0;
    totalLegal = 0;

    for (const d of inn2Deliveries) {
      seq += 1;
      totalRuns += d.runs + d.extras;
      if (d.isLegal) totalLegal += 1;
      balls.push({
        matchId: liveMatchId,
        sequenceNumber: seq,
        innings: 2,
        over: d.over,
        ballNumber: d.ballNumber,
        runs: d.runs,
        wickets: 0,
        extras: d.extras,
        extraType: d.extraType,
        isLegal: d.isLegal,
        isBoundary: d.runs === 4 || d.runs === 6,
        isWicket: false,
        eventLabel: d.eventLabel,
        totalRuns,
        totalWickets,
        totalLegalBalls: totalLegal,
        oversDisplay: buildOversDisplay(totalLegal),
        runRate: calcRunRate(totalRuns, totalLegal),
        commentary: d.commentary,
      });
    }

    await prisma.ball.createMany({ data: balls });

    // Seed Innings 1 Summary (grounded strictly in seeded Innings 1 balls above)
    await prisma.inningsSummary.create({
      data: {
        matchId: liveMatchId,
        innings: 1,
        battingTeam: 'Mumbai',
        bowlingTeam: 'Bengaluru',
        finalRuns: 28,
        finalWickets: 1,
        legalBalls: 18,
        oversDisplay: '3.0',
        runRate: 9.33,
        target: 29,
        resultSummary: null,
        matchSituation: 'Bengaluru need 29 runs in 3.0 overs to win.',
        headline: 'Mumbai post a brisk 28/1 anchored by Over 2 surge',
        recap:
          'Mumbai scored 28/1 across 3.0 overs at 9.33 runs per over. After a steady 9-run opening over, Over 2 delivered 12 runs alongside the lone wicket before a disciplined 7-run final over.',
        scoringPattern:
          'Scoring peaked in Over 2 (12 runs) with a six and a four, flanked by controlled returns in Over 1 (9) and Over 3 (7).',
        keyMoments: [
          {
            seq: 7,
            overLabel: '1.1',
            title: 'Opening six sparks Over 2',
            detail: 'Mumbai struck a six over deep mid-wicket to launch the highest-scoring over (12 runs).',
          },
          {
            seq: 8,
            overLabel: '1.2',
            title: 'Lone wicket falls',
            detail: 'Bengaluru broke through immediately after the six with a catch at long-off.',
          },
        ],
        assessment:
          'A competitive 3-over total built on clean boundary hitting, leaving Bengaluru needing 29 at 9.67 runs per over.',
        overBreakdown: [
          { over: 0, overNumber: 1, runs: 9, wickets: 0, legalBalls: 6, fours: 1, sixes: 0, wides: 0, noBalls: 0 },
          { over: 1, overNumber: 2, runs: 12, wickets: 1, legalBalls: 6, fours: 1, sixes: 1, wides: 0, noBalls: 0 },
          { over: 2, overNumber: 3, runs: 7, wickets: 0, legalBalls: 6, fours: 0, sixes: 0, wides: 0, noBalls: 0 },
        ],
        totals: {
          fours: 2,
          sixes: 1,
          wides: 0,
          noBalls: 0,
          byes: 0,
          legByes: 0,
          dotBalls: 5,
          extrasRuns: 0,
        },
        model: 'e2e-seed-fixture',
      },
    });

    // Seed scored predictions on Innings 1 so Leaderboard renders deterministically
    await prisma.prediction.createMany({
      data: [
        {
          matchId: liveMatchId,
          userId: aliceUser.id,
          innings: 1,
          over: 0,
          bucket: '6-10',
          status: 'SCORED',
          actualRuns: 9,
          actualBucket: '6-10',
          pointsAwarded: 10,
          isCorrect: true,
          settledAt: new Date(),
        },
        {
          matchId: liveMatchId,
          userId: aliceUser.id,
          innings: 1,
          over: 1,
          bucket: '11+',
          status: 'SCORED',
          actualRuns: 12,
          actualBucket: '11+',
          pointsAwarded: 10,
          isCorrect: true,
          settledAt: new Date(),
        },
        {
          matchId: liveMatchId,
          userId: rohanUser.id,
          innings: 1,
          over: 0,
          bucket: '11+',
          status: 'SCORED',
          actualRuns: 9,
          actualBucket: '6-10',
          pointsAwarded: 3,
          isCorrect: false,
          settledAt: new Date(),
        },
      ],
    });

    // Isolated Match 2: Fresh match for admin-only Next Ball simulation test
    await prisma.match.create({
      data: {
        id: simMatchId,
        title: 'DEL vs CHE — E2E Sim Match (3 Overs)',
        teamA: 'Delhi',
        teamB: 'Chennai',
        venue: 'Arun Jaitley Stadium (E2E)',
        format: 'T20',
        status: 'LIVE',
        totalOvers: 3,
        currentInnings: 1,
        battingTeam: 'Delhi',
        bowlingTeam: 'Chennai',
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        lastSequenceNumber: 0,
        simulatorActive: false,
      },
    });

    const state: E2eRunState = {
      runId,
      liveMatchId,
      simMatchId,
      fanUser: {
        id: fanUser.id,
        name: fanUser.name,
        email: fanUser.email,
        password: fanPassword,
      },
      adminUser: {
        id: adminUser.id,
        name: adminUser.name,
        email: adminUser.email,
        password: adminPassword,
      },
      seededUserIds: [fanUser.id, adminUser.id, aliceUser.id, rohanUser.id],
      emailPrefix,
      apiURL,
      baseURL,
    };

    writeRunState(state);
    console.log(`[e2e-setup] Seeded isolated matches: ${liveMatchId}, ${simMatchId}`);
  } finally {
    await prisma.$disconnect();
  }
}

export default globalSetup;
