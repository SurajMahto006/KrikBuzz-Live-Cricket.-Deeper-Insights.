import {
  LeaderboardResponseSchema,
  SubmitPredictionResponseSchema,
  type PredictionBucket,
} from '@krikbuzz/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { signAccessToken } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import {
  assertPredictionAllowed,
  type PredictionRepository,
  type PredictionRow,
} from '../repositories/prediction.repository.js';
import {
  rankLeaderboard,
  runsToBucket,
  scorePrediction,
  type LeaderboardAggregateRow,
} from '../services/prediction-scoring.js';
import { createPredictionService } from '../services/prediction.service.js';

const TEST_JWT_SECRET = 'prediction-test-jwt-secret-at-least-32-chars!!';

function createMemoryPredictionRepo() {
  const matches = new Map([
    [
      'demo',
      {
        id: 'demo',
        status: 'LIVE',
        totalOvers: 5,
        currentInnings: 1,
        legalBalls: 0,
      },
    ],
  ]);
  const balls: Array<{ matchId: string; innings: number; over: number; runs: number; isLegal: boolean }> = [];
  const users = new Map([
    ['fan-1', 'Aarav'],
    ['fan-2', 'Meera'],
    ['fan-3', 'Kabir'],
  ]);
  const predictions: PredictionRow[] = [];
  let seq = 0;

  const repo: PredictionRepository = {
    async submitPrediction(data) {
      const match = matches.get(data.matchId);
      if (!match) {
        throw new AppError(`Match not found: ${data.matchId}`, 404, 'MATCH_NOT_FOUND');
      }
      const hasBallInOver = balls.some(
        (b) => b.matchId === data.matchId && b.innings === data.innings && b.over === data.over,
      );
      assertPredictionAllowed({
        match,
        innings: data.innings,
        over: data.over,
        hasBallInOver,
      });
      const dup = predictions.find(
        (p) =>
          p.userId === data.userId &&
          p.matchId === data.matchId &&
          p.innings === data.innings &&
          p.over === data.over,
      );
      if (dup) {
        throw new AppError(
          'You have already submitted a prediction for this over',
          409,
          'PREDICTION_ALREADY_EXISTS',
        );
      }
      seq += 1;
      const row: PredictionRow = {
        id: `pred-${seq}`,
        matchId: data.matchId,
        userId: data.userId,
        cycleNumber: 1,
        innings: data.innings,
        over: data.over,
        bucket: data.bucket,
        status: 'PENDING',
        actualRuns: null,
        actualBucket: null,
        pointsAwarded: 0,
        isCorrect: false,
        createdAt: new Date(),
        settledAt: null,
      };
      predictions.push(row);
      return row;
    },

    async getLeaderboard(matchId) {
      if (!matches.has(matchId)) {
        throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
      }
      const byUser = new Map<string, LeaderboardAggregateRow>();
      for (const p of predictions.filter((item) => item.matchId === matchId)) {
        let entry = byUser.get(p.userId);
        if (!entry) {
          entry = {
            userId: p.userId,
            displayName: users.get(p.userId) ?? p.userId,
            totalPoints: 0,
            correctPredictions: 0,
            totalPredictions: 0,
          };
          byUser.set(p.userId, entry);
        }
        entry.totalPredictions += 1;
        if (p.status === 'SCORED') {
          entry.totalPoints += p.pointsAwarded;
          if (p.isCorrect) entry.correctPredictions += 1;
        }
      }
      return rankLeaderboard(Array.from(byUser.values()));
    },
  };

  function recordBallAndMaybeScore(innings: number, over: number, runs: number, isLegal: boolean) {
    balls.push({ matchId: 'demo', innings, over, runs, isLegal });
    const match = matches.get('demo')!;
    if (isLegal) {
      match.legalBalls += 1;
    }
    const overLegal = balls.filter(
      (b) => b.matchId === 'demo' && b.innings === innings && b.over === over && b.isLegal,
    ).length;
    if (isLegal && overLegal === 6) {
      const totalRuns = balls
        .filter((b) => b.matchId === 'demo' && b.innings === innings && b.over === over)
        .reduce((sum, b) => sum + b.runs, 0);
      for (const p of predictions) {
        if (
          p.matchId === 'demo' &&
          p.innings === innings &&
          p.over === over &&
          p.status === 'PENDING'
        ) {
          const scored = scorePrediction(p.bucket as PredictionBucket, totalRuns);
          p.status = 'SCORED';
          p.actualRuns = scored.actualRuns;
          p.actualBucket = scored.actualBucket;
          p.pointsAwarded = scored.pointsAwarded;
          p.isCorrect = scored.isCorrect;
          p.settledAt = new Date();
        }
      }
    }
  }

  return { repo, matches, predictions, recordBallAndMaybeScore };
}

function makeToken(id: string, role: 'fan' | 'admin') {
  return signAccessToken(
    { id, email: `${id}@example.com`, role },
    { secret: TEST_JWT_SECRET },
  );
}

describe('Prediction bucket scoring & leaderboard ranking', () => {
  it('maps runs to exact buckets and scores exact=10, adjacent=3, miss=0', () => {
    expect(runsToBucket(0)).toBe('0-5');
    expect(runsToBucket(5)).toBe('0-5');
    expect(runsToBucket(6)).toBe('6-10');
    expect(runsToBucket(10)).toBe('6-10');
    expect(runsToBucket(11)).toBe('11+');
    expect(runsToBucket(24)).toBe('11+');

    expect(scorePrediction('6-10', 8)).toEqual({
      actualRuns: 8,
      actualBucket: '6-10',
      pointsAwarded: 10,
      isCorrect: true,
    });
    expect(scorePrediction('0-5', 8)).toEqual({
      actualRuns: 8,
      actualBucket: '6-10',
      pointsAwarded: 3,
      isCorrect: false,
    });
    expect(scorePrediction('11+', 8)).toEqual({
      actualRuns: 8,
      actualBucket: '6-10',
      pointsAwarded: 3,
      isCorrect: false,
    });
    expect(scorePrediction('0-5', 14)).toEqual({
      actualRuns: 14,
      actualBucket: '11+',
      pointsAwarded: 0,
      isCorrect: false,
    });
    expect(scorePrediction('11+', 3)).toEqual({
      actualRuns: 3,
      actualBucket: '0-5',
      pointsAwarded: 0,
      isCorrect: false,
    });
  });

  it('ranks leaderboard deterministically with tie-breaking rules', () => {
    const ranked = rankLeaderboard([
      { userId: 'u-b', displayName: 'Zara', totalPoints: 13, correctPredictions: 1, totalPredictions: 2 },
      { userId: 'u-c', displayName: 'Amit', totalPoints: 13, correctPredictions: 1, totalPredictions: 2 },
      { userId: 'u-d', displayName: 'Riya', totalPoints: 13, correctPredictions: 1, totalPredictions: 3 },
      { userId: 'u-a', displayName: 'Vikram', totalPoints: 13, correctPredictions: 1, totalPredictions: 2 },
      { userId: 'u-top', displayName: 'Dev', totalPoints: 20, correctPredictions: 2, totalPredictions: 2 },
    ]);

    expect(ranked.map((r) => [r.rank, r.userId, r.displayName])).toEqual([
      [1, 'u-top', 'Dev'],
      [2, 'u-c', 'Amit'],
      [3, 'u-a', 'Vikram'],
      [4, 'u-b', 'Zara'],
      [5, 'u-d', 'Riya'],
    ]);
  });
});

describe('POST /api/matches/:id/predictions & GET /api/matches/:id/leaderboard', () => {
  function setup() {
    const memory = createMemoryPredictionRepo();
    const predictionService = createPredictionService(memory.repo);
    const app = createApp({
      matchRouterOptions: {
        jwtConfig: { secret: TEST_JWT_SECRET },
        predictionService,
      },
    });
    return { app, ...memory };
  }

  it('allows authenticated fans, rejects unauthenticated users and admins', async () => {
    const { app } = setup();

    const noAuth = await request(app)
      .post('/api/matches/demo/predictions')
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(noAuth.status).toBe(401);
    expect(noAuth.body.error.code).toBe('AUTH_REQUIRED');

    const adminRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${makeToken('admin-1', 'admin')}`)
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(adminRes.status).toBe(403);
    expect(adminRes.body.error.code).toBe('FORBIDDEN');

    const fanRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${makeToken('fan-1', 'fan')}`)
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(fanRes.status).toBe(201);
    const parsed = SubmitPredictionResponseSchema.parse(fanRes.body);
    expect(parsed.prediction.status).toBe('PENDING');
    expect(parsed.prediction.bucket).toBe('6-10');
    expect(parsed.prediction.over).toBe(2);
  });

  it('rejects invalid bucket, invalid over, invalid innings, and duplicates', async () => {
    const { app } = setup();
    const fanToken = makeToken('fan-1', 'fan');

    const badBucket = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '12-15' });
    expect(badBucket.status).toBe(400);
    expect(badBucket.body.error.code).toBe('VALIDATION_ERROR');

    const negativeOver = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: -1, bucket: '0-5' });
    expect(negativeOver.status).toBe(400);
    expect(negativeOver.body.error.code).toBe('VALIDATION_ERROR');

    const outOfRangeOver = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 5, bucket: '0-5' }); // 5-over match uses 0..4
    expect(outOfRangeOver.status).toBe(400);
    expect(outOfRangeOver.body.error.code).toBe('INVALID_OVER');

    const badInnings = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 3, over: 1, bucket: '0-5' });
    expect(badInnings.status).toBe(400);
    expect(badInnings.body.error.code).toBe('VALIDATION_ERROR');

    const first = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(first.status).toBe(201);

    const dup = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '11+' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('PREDICTION_ALREADY_EXISTS');
  });

  it('locks predictions as soon as the first ball (even a wide) of an over is bowled and rejects completed innings', async () => {
    const { app, matches, recordBallAndMaybeScore } = setup();
    const fanToken = makeToken('fan-1', 'fan');

    // First delivery of over 0 is a WIDE (illegal ball; legalBalls stays 0!)
    recordBallAndMaybeScore(1, 0, 1, false);
    const afterWide = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 0, bucket: '6-10' });
    expect(afterWide.status).toBe(409);
    expect(afterWide.body.error.code).toBe('OVER_ALREADY_STARTED');

    // Future over 1 is still open
    const nextOver = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(nextOver.status).toBe(201);

    // Completed innings 1 rejects innings 1 predictions during INNINGS_BREAK
    matches.get('demo')!.status = 'INNINGS_BREAK';
    const inn1DuringBreak = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 4, bucket: '11+' });
    expect(inn1DuringBreak.status).toBe(409);
    expect(inn1DuringBreak.body.error.code).toBe('INNINGS_COMPLETED');

    // Completed match rejects all predictions
    matches.get('demo')!.status = 'COMPLETED';
    const afterComplete = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 2, over: 0, bucket: '6-10' });
    expect(afterComplete.status).toBe(409);
    expect(afterComplete.body.error.code).toBe('MATCH_FINISHED');
  });

  it('does not score incomplete overs, scores completed overs once, and returns ranked leaderboard', async () => {
    const { app, recordBallAndMaybeScore } = setup();

    // 3 fans predict over 0: fan-1 exact (11+), fan-2 adjacent (6-10), fan-3 miss (0-5)
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${makeToken('fan-1', 'fan')}`)
      .send({ innings: 1, over: 0, bucket: '11+' });
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${makeToken('fan-2', 'fan')}`)
      .send({ innings: 1, over: 0, bucket: '6-10' });
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${makeToken('fan-3', 'fan')}`)
      .send({ innings: 1, over: 0, bucket: '0-5' });

    // Bowl 5 legal balls + 1 wide (incomplete over => 0 points scored yet!)
    recordBallAndMaybeScore(1, 0, 1, true);
    recordBallAndMaybeScore(1, 0, 4, true);
    recordBallAndMaybeScore(1, 0, 1, false); // wide
    recordBallAndMaybeScore(1, 0, 2, true);
    recordBallAndMaybeScore(1, 0, 4, true);
    recordBallAndMaybeScore(1, 0, 0, true); // 5 legal balls, 12 runs

    const beforeComplete = await request(app).get('/api/matches/demo/leaderboard');
    expect(beforeComplete.status).toBe(200);
    const lbBefore = LeaderboardResponseSchema.parse(beforeComplete.body).leaderboard;
    expect(lbBefore.every((e) => e.totalPoints === 0 && e.correctPredictions === 0)).toBe(true);

    // 6th legal ball completes over 0 (total 13 runs => bucket '11+')
    recordBallAndMaybeScore(1, 0, 1, true);

    const afterComplete = await request(app).get('/api/matches/demo/leaderboard');
    expect(afterComplete.status).toBe(200);
    const lbAfter = LeaderboardResponseSchema.parse(afterComplete.body).leaderboard;
    expect(lbAfter).toEqual([
      { rank: 1, userId: 'fan-1', displayName: 'Aarav', totalPoints: 10, correctPredictions: 1, totalPredictions: 1, cyclesPlayed: 1, latestCycle: 1 },
      { rank: 2, userId: 'fan-2', displayName: 'Meera', totalPoints: 3, correctPredictions: 0, totalPredictions: 1, cyclesPlayed: 1, latestCycle: 1 },
      { rank: 3, userId: 'fan-3', displayName: 'Kabir', totalPoints: 0, correctPredictions: 0, totalPredictions: 1, cyclesPlayed: 1, latestCycle: 1 },
    ]);
  });
});
