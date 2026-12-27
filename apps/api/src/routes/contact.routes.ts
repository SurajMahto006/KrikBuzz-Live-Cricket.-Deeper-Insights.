import { ContactRequestSchema } from '@krikbuzz/shared';
import { Router } from 'express';
import { AppError } from '../lib/errors.js';
import { SlidingWindowRateLimiter } from '../lib/rate-limit.js';

const contactLimiter = new SlidingWindowRateLimiter(5, 15 * 60_000);

export function createContactRouter(): Router {
  const router = Router();

  router.post('/', (req, res, next) => {
    try {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      const limit = contactLimiter.check(`contact:${ip}`);
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSeconds));
        throw new AppError(
          'Too many messages sent recently. Please try again later.',
          429,
          'RATE_LIMIT_EXCEEDED',
        );
      }

      ContactRequestSchema.parse(req.body);

      // No email delivery provider is configured yet; never pretend a message was sent.
      throw new AppError(
        'Message delivery is not configured yet. Please connect an email provider to enable contact submissions.',
        503,
        'EMAIL_PROVIDER_NOT_CONFIGURED',
      );
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export const contactRouter = createContactRouter();
