import { Router } from 'express';
import type { AuthService } from '../services/auth.service.js';
import type { MatchService } from '../services/match.service.js';
import { createAuthRouter } from './auth.routes.js';
import { createContactRouter } from './contact.routes.js';
import { createExternalMatchRouter } from './external-match.routes.js';
import { healthRouter } from './health.routes.js';
import { createMatchRouter, type MatchRouterOptions } from './match.routes.js';
import type { ExternalCommentaryService } from '../services/external-commentary.service.js';
import type { SportScoreService } from '../services/sportscore.service.js';

export interface ApiRouterOptions {
  authService?: AuthService;
  matchService?: MatchService;
  matchRouterOptions?: MatchRouterOptions;
  sportScoreService?: SportScoreService;
  externalCommentaryService?: ExternalCommentaryService;
}

export function createApiRouter(options: ApiRouterOptions = {}): Router {
  const router = Router();

  router.use(healthRouter);
  router.use('/auth', createAuthRouter(options.authService, options.matchRouterOptions?.jwtConfig));
  router.use('/contact', createContactRouter());
  router.use('/matches', createMatchRouter(options.matchService, options.matchRouterOptions));
  router.use(
    '/external',
    createExternalMatchRouter(options.sportScoreService, options.externalCommentaryService),
  );

  return router;
}

export const apiRouter = createApiRouter();
