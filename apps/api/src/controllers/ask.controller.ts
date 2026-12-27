import { AskMatchRequestSchema } from '@krikbuzz/shared';
import type { Request, Response } from 'express';
import { AppError } from '../lib/errors.js';
import { askService, type AskService } from '../services/ask.service.js';

function parseMatchId(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^[a-zA-Z0-9_-]{1,64}$/.test(value)) {
    throw new AppError('Invalid match ID format', 400, 'INVALID_MATCH_ID');
  }
  return value;
}

export function createAskController(service: AskService = askService) {
  return {
    async ask(req: Request, res: Response): Promise<void> {
      const matchId = parseMatchId(req.params.id);
      const input = AskMatchRequestSchema.parse(req.body);
      const answer = await service.askMatch(matchId, input.question);
      res.status(200).json({ answer });
    },
  };
}

export const askController = createAskController();
