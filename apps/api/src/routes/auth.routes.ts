import { Router } from 'express';
import { createAuthController } from '../controllers/auth.controller.js';
import type { JwtConfig } from '../lib/auth.js';
import { createAuthenticateMiddleware } from '../middleware/auth.js';
import type { AuthService } from '../services/auth.service.js';

export function createAuthRouter(service?: AuthService, jwtConfig?: JwtConfig): Router {
  const router = Router();
  const controller = createAuthController(service);
  const authenticate = createAuthenticateMiddleware(jwtConfig);

  router.post('/signup', (req, res, next) => {
    void controller.signup(req, res).catch(next);
  });

  router.post('/login', (req, res, next) => {
    void controller.login(req, res).catch(next);
  });

  router.get('/me', authenticate, (req, res, next) => {
    void controller.getMe(req, res).catch(next);
  });

  router.patch('/me', authenticate, (req, res, next) => {
    void controller.updateMe(req, res).catch(next);
  });

  router.post('/forgot-password', (req, res, next) => {
    void controller.forgotPassword(req, res).catch(next);
  });

  router.post('/reset-password', (req, res, next) => {
    void controller.resetPassword(req, res).catch(next);
  });

  return router;
}

export const authRouter = createAuthRouter();
