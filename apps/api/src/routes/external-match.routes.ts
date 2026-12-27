import { Router } from 'express';
import { createExternalMatchController } from '../controllers/external-match.controller.js';
import type { ExternalCommentaryService } from '../services/external-commentary.service.js';
import type { SportScoreService } from '../services/sportscore.service.js';

export function createExternalMatchRouter(
  service?: SportScoreService,
  commentaryService?: ExternalCommentaryService,
): Router {
  const router = Router();
  const controller = createExternalMatchController(service, commentaryService);

  router.get('/matches', (req, res, next) => {
    void controller.listMatches(req, res).catch(next);
  });

  router.get('/matches/:slug', (req, res, next) => {
    void controller.getMatch(req, res).catch(next);
  });

  router.get('/matches/:slug/commentary', (req, res, next) => {
    void controller.getCommentary(req, res).catch(next);
  });

  router.get('/players/:slug', (req, res, next) => {
    void controller.getPlayer(req, res).catch(next);
  });

  return router;
}

export const externalMatchRouter = createExternalMatchRouter();
