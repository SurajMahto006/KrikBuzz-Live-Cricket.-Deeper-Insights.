import { LoginRequestSchema, SignupRequestSchema } from '@krikbuzz/shared';
import type { Request, Response } from 'express';
import { authService, type AuthService } from '../services/auth.service.js';

export function createAuthController(service: AuthService = authService) {
  return {
    async signup(req: Request, res: Response): Promise<void> {
      const input = SignupRequestSchema.parse(req.body);
      const result = await service.signup(input);
      res.status(201).json(result);
    },

    async login(req: Request, res: Response): Promise<void> {
      const input = LoginRequestSchema.parse(req.body);
      const result = await service.login(input);
      res.status(200).json(result);
    },
  };
}

export const authController = createAuthController();
