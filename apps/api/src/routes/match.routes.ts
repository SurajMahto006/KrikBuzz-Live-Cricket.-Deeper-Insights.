import { Router } from 'express';
import { createAskController } from '../controllers/ask.controller.js';
import { createChatController } from '../controllers/chat.controller.js';
import { createInningsSummaryController } from '../controllers/innings-summary.controller.js';
import { createMatchController, type MatchControllerOptions } from '../controllers/match.controller.js';
import { createPredictionController } from '../controllers/prediction.controller.js';
import type { JwtConfig } from '../lib/auth.js';
import { createAuthenticateMiddleware, requireAdmin, requireRole } from '../middleware/auth.js';
import type { AskService } from '../services/ask.service.js';
import type { ChatService } from '../services/chat.service.js';
import type { InningsSummaryService } from '../services/innings-summary.service.js';
import type { MatchService } from '../services/match.service.js';
import type { PredictionService } from '../services/prediction.service.js';

export interface MatchRouterOptions extends MatchControllerOptions {
  jwtConfig?: JwtConfig;
  predictionService?: PredictionService;
  chatService?: ChatService;
  askService?: AskService;
  inningsSummaryService?: InningsSummaryService;
}

export function createMatchRouter(service?: MatchService, options: MatchRouterOptions = {}): Router {
  const router = Router();
  const controller = createMatchController(service, options);
  const predictions = createPredictionController(options.predictionService);
  const chat = createChatController(options.chatService);
  const ask = createAskController(options.askService);
  const summaries = createInningsSummaryController(options.inningsSummaryService);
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

  router.post('/:id/predictions', authenticate, requireRole('fan'), (req, res, next) => {
    void predictions.submit(req, res).catch(next);
  });

  router.get('/:id/leaderboard', (req, res, next) => {
    void predictions.getLeaderboard(req, res).catch(next);
  });

  router.post('/:id/chat', authenticate, requireRole('fan'), (req, res, next) => {
    void chat.sendMessage(req, res).catch(next);
  });

  router.post('/:id/ask', (req, res, next) => {
    void ask.ask(req, res).catch(next);
  });

  router.get('/:id/summaries', (req, res, next) => {
    void summaries.getSummaries(req, res).catch(next);
  });

  return router;
}

export const matchRouter = createMatchRouter();
