import { SubmitPredictionRequestSchema } from '@krikbuzz/shared';
import type { Request, Response } from 'express';
import { AppError } from '../lib/errors.js';
import { predictionService, type PredictionService } from '../services/prediction.service.js';

function parseMatchId(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^[a-zA-Z0-9_-]{1,64}$/.test(value)) {
    throw new AppError('Invalid match ID format', 400, 'INVALID_MATCH_ID');
  }
  return value;
}

export function createPredictionController(service: PredictionService = predictionService) {
  return {
    async submit(req: Request, res: Response): Promise<void> {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'AUTH_REQUIRED');
      }
      const matchId = parseMatchId(req.params.id);
      const input = SubmitPredictionRequestSchema.parse(req.body);
      const prediction = await service.submitPrediction(matchId, req.user.id, input);
      res.status(201).json({ prediction });
    },

    async getLeaderboard(req: Request, res: Response): Promise<void> {
      const matchId = parseMatchId(req.params.id);
      const leaderboard = await service.getLeaderboard(matchId);
      res.status(200).json({ leaderboard });
    },
  };
}

export const predictionController = createPredictionController();
