import type { Request, Response } from 'express';
import { AppError } from '../lib/errors.js';
import {
  inningsSummaryService,
  type InningsSummaryService,
} from '../services/innings-summary.service.js';

function parseMatchId(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^[a-zA-Z0-9_-]{1,64}$/.test(value)) {
    throw new AppError('Invalid match ID format', 400, 'INVALID_MATCH_ID');
  }
  return value;
}

export function createInningsSummaryController(
  service: InningsSummaryService = inningsSummaryService,
) {
  return {
    async getSummaries(req: Request, res: Response): Promise<void> {
      const matchId = parseMatchId(req.params.id);
      const rawCycle = req.query.cycle;
      let cycleNumber: number | undefined;
      if (rawCycle !== undefined && rawCycle !== '') {
        if (typeof rawCycle !== 'string' || !/^[1-9]\d*$/.test(rawCycle)) {
          throw new AppError(
            'Query parameter "cycle" must be a positive integer',
            400,
            'INVALID_CYCLE',
          );
        }
        cycleNumber = Number.parseInt(rawCycle, 10);
      }
      const summaries = await service.getSummaries(matchId, cycleNumber);
      res.status(200).json({ summaries });
    },
  };
}

export const inningsSummaryController = createInningsSummaryController();
