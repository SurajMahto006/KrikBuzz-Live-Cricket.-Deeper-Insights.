import { Router } from 'express';
import type { AuthService } from '../services/auth.service.js';
import type { MatchService } from '../services/match.service.js';
import { createAuthRouter } from './auth.routes.js';
import { healthRouter } from './health.routes.js';
import { createMatchRouter, type MatchRouterOptions } from './match.routes.js';

export interface ApiRouterOptions {
  authService?: AuthService;
  matchService?: MatchService;
  matchRouterOptions?: MatchRouterOptions;
}

export function createApiRouter(options: ApiRouterOptions = {}): Router {
  const router = Router();

  router.use(healthRouter);
  router.use('/auth', createAuthRouter(options.authService));
  router.use('/matches', createMatchRouter(options.matchService, options.matchRouterOptions));

  return router;
}

export const apiRouter = createApiRouter();
