import type { MatchBall, MatchSummary } from '@krikbuzz/shared';
import { AppError } from '../lib/errors.js';
import {
  prismaMatchRepository,
  toMatchBall,
  toMatchSummary,
  type MatchRepository,
  type RecordBallOptions,
} from '../repositories/match.repository.js';
import type { DeliveryInput } from './scoring.js';

export type BallBroadcastListener = (ball: MatchBall) => void;
export type InningsEndedListener = (match: MatchSummary, innings: number) => void;

export interface MatchService {
  listMatches(): Promise<MatchSummary[]>;
  getMatchById(matchId: string): Promise<MatchSummary>;
  getBallsSince(matchId: string, since: number): Promise<MatchBall[]>;
  ensureDemoMatch(): Promise<MatchSummary>;
  recordDelivery(
    matchId: string,
    delivery: DeliveryInput,
    options?: RecordBallOptions,
  ): Promise<{ match: MatchSummary; ball: MatchBall }>;
  setBallListener(listener: BallBroadcastListener | null): void;
  setInningsEndedListener(listener: InningsEndedListener | null): void;
}

export function createMatchService(
  repository: MatchRepository = prismaMatchRepository,
): MatchService {
  let onBallCommitted: BallBroadcastListener | null = null;
  let onInningsEnded: InningsEndedListener | null = null;

  return {
    setBallListener(listener) {
      onBallCommitted = listener;
    },

    setInningsEndedListener(listener) {
      onInningsEnded = listener;
    },

    async listMatches() {
      const rows = await repository.listMatches();
      return rows.map(toMatchSummary);
    },

    async getMatchById(matchId) {
      const row = await repository.findMatchById(matchId);
      if (!row) {
        throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
      }
      return toMatchSummary(row);
    },

    async getBallsSince(matchId, since) {
      const match = await repository.findMatchById(matchId);
      if (!match) {
        throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
      }
      const rows = await repository.getBallsSince(matchId, since);
      return rows.map(toMatchBall);
    },

    async ensureDemoMatch() {
      const row = await repository.ensureDemoMatch();
      return toMatchSummary(row);
    },

    async recordDelivery(matchId, delivery, options) {
      // Persist ball and match state atomically FIRST; broadcast only after commit.
      const result = await repository.recordBallAtomic(matchId, delivery, options);
      const match = toMatchSummary(result.match);
      const ball = toMatchBall(result.ball);

      if (onBallCommitted) {
        try {
          onBallCommitted(ball);
        } catch (err) {
          console.error('[match] Ball broadcast listener error:', err);
        }
      }

      const innings1Ended = match.status === 'INNINGS_BREAK' && ball.innings === 1;
      const innings2Ended = match.status === 'COMPLETED' && ball.innings === 2;
      if ((innings1Ended || innings2Ended) && onInningsEnded) {
        try {
          onInningsEnded(match, ball.innings);
        } catch (err) {
          console.error('[match] Innings-ended listener error:', err);
        }
      }

      return { match, ball };
    },
  };
}

export const matchService: MatchService = createMatchService();
