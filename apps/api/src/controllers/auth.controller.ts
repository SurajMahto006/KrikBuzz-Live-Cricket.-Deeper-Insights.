import {
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  ResetPasswordRequestSchema,
  SignupRequestSchema,
  UpdateProfileRequestSchema,
} from '@krikbuzz/shared';
import type { Request, Response } from 'express';
import { AppError } from '../lib/errors.js';
import { SlidingWindowRateLimiter } from '../lib/rate-limit.js';
import { authService, type AuthService } from '../services/auth.service.js';

const forgotPasswordLimiter = new SlidingWindowRateLimiter(5, 15 * 60_000);
const resetPasswordLimiter = new SlidingWindowRateLimiter(10, 15 * 60_000);

function getClientKey(req: Request, prefix: string): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return `${prefix}:${ip}`;
}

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

    async getMe(req: Request, res: Response): Promise<void> {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'AUTH_REQUIRED');
      }
      const user = await service.getProfile(req.user.id);
      res.status(200).json({ user });
    },

    async updateMe(req: Request, res: Response): Promise<void> {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'AUTH_REQUIRED');
      }
      const input = UpdateProfileRequestSchema.parse(req.body);
      const user = await service.updateProfileName(req.user.id, input.name);
      res.status(200).json({ user });
    },

    async forgotPassword(req: Request, res: Response): Promise<void> {
      const limit = forgotPasswordLimiter.check(getClientKey(req, 'forgot'));
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSeconds));
        throw new AppError(
          'Too many password reset requests. Please try again later.',
          429,
          'RATE_LIMIT_EXCEEDED',
        );
      }

      // Validate input shape without revealing whether the email exists.
      ForgotPasswordRequestSchema.parse(req.body);

      // No email delivery provider is configured yet; fail honestly instead of faking delivery.
      throw new AppError(
        'Password recovery emails are not configured on this server yet. Please contact the administrator.',
        503,
        'EMAIL_PROVIDER_NOT_CONFIGURED',
      );
    },

    async resetPassword(req: Request, res: Response): Promise<void> {
      const limit = resetPasswordLimiter.check(getClientKey(req, 'reset'));
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSeconds));
        throw new AppError(
          'Too many password reset attempts. Please try again later.',
          429,
          'RATE_LIMIT_EXCEEDED',
        );
      }

      ResetPasswordRequestSchema.parse(req.body);

      throw new AppError(
        'Password reset is not enabled until an email delivery provider is configured.',
        503,
        'EMAIL_PROVIDER_NOT_CONFIGURED',
      );
    },
  };
}

export const authController = createAuthController();
