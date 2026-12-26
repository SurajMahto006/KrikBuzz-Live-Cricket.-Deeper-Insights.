import { Router } from 'express';
import { createAuthController } from '../controllers/auth.controller.js';
import type { AuthService } from '../services/auth.service.js';

export function createAuthRouter(service?: AuthService): Router {
  const router = Router();
  const controller = createAuthController(service);

  router.post('/signup', (req, res, next) => {
    void controller.signup(req, res).catch(next);
  });

  router.post('/login', (req, res, next) => {
    void controller.login(req, res).catch(next);
  });

  return router;
}

export const authRouter = createAuthRouter();
