import { Router } from 'express';
import { createMatchController, type MatchControllerOptions } from '../controllers/match.controller.js';
import type { JwtConfig } from '../lib/auth.js';
import { createAuthenticateMiddleware, requireAdmin } from '../middleware/auth.js';
import type { MatchService } from '../services/match.service.js';

export interface MatchRouterOptions extends MatchControllerOptions {
  jwtConfig?: JwtConfig;
}

export function createMatchRouter(service?: MatchService, options: MatchRouterOptions = {}): Router {
  const router = Router();
  const controller = createMatchController(service, options);
  const authenticate = createAuthenticateMiddleware(options.jwtConfig);

  router.get('/', (req, res, next) => {
    void controller.listMatches(req, res).catch(next);
  });

  router.get('/:id', (req, res, next) => {
    void controller.getMatch(req, res).catch(next);
  });

  router.get('/:id/balls', (req, res, next) => {
    void controller.getBalls(req, res).catch(next);
  });

  router.post('/:id/simulate', authenticate, requireAdmin, (req, res, next) => {
    void controller.simulate(req, res).catch(next);
  });

  return router;
}

export const matchRouter = createMatchRouter();
