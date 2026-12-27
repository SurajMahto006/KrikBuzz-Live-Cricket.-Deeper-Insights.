import type { Request, Response } from 'express';
import { AppError } from '../lib/errors.js';
import {
  externalCommentaryService,
  type ExternalCommentaryService,
} from '../services/external-commentary.service.js';
import { sportScoreService, type SportScoreService } from '../services/sportscore.service.js';

function parseSlugParam(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) {
    throw new AppError('Match slug is required.', 400, 'INVALID_EXTERNAL_MATCH_SLUG');
  }
  return value;
}

export function createExternalMatchController(
  service: SportScoreService = sportScoreService,
  commentaryService: ExternalCommentaryService = externalCommentaryService,
) {
  return {
    async listMatches(_req: Request, res: Response): Promise<void> {
      const payload = await service.listMatches();
      res.status(200).json(payload);
    },

    async getMatch(req: Request, res: Response): Promise<void> {
      const slug = parseSlugParam(req.params.slug);
      const payload = await service.getMatchBySlug(slug);
      res.status(200).json(payload);
    },

    async getCommentary(req: Request, res: Response): Promise<void> {
      const slug = parseSlugParam(req.params.slug);
      const payload = await commentaryService.getCommentaryForSlug(slug);
      res.status(200).json(payload);
    },

    async getPlayer(req: Request, res: Response): Promise<void> {
      const slug = parseSlugParam(req.params.slug);
      const payload = await service.getPlayerBySlug(slug);
      res.status(200).json(payload);
    },
  };
}

export const externalMatchController = createExternalMatchController();
