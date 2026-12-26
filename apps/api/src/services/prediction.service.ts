import type {
  LeaderboardEntry,
  PredictionDto,
  SubmitPredictionRequest,
} from '@krikbuzz/shared';
import {
  prismaPredictionRepository,
  toPredictionDto,
  type PredictionRepository,
} from '../repositories/prediction.repository.js';

export interface PredictionService {
  submitPrediction(
    matchId: string,
    userId: string,
    input: SubmitPredictionRequest,
  ): Promise<PredictionDto>;
  getLeaderboard(matchId: string): Promise<LeaderboardEntry[]>;
}

export function createPredictionService(
  repository: PredictionRepository = prismaPredictionRepository,
): PredictionService {
  return {
    async submitPrediction(matchId, userId, input) {
      const row = await repository.submitPrediction({
        matchId,
        userId,
        innings: input.innings,
        over: input.over,
        bucket: input.bucket,
      });
      return toPredictionDto(row);
    },

    async getLeaderboard(matchId) {
      return repository.getLeaderboard(matchId);
    },
  };
}

export const predictionService: PredictionService = createPredictionService();
