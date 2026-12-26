import { SendChatMessageRequestSchema } from '@krikbuzz/shared';
import type { Request, Response } from 'express';
import { AppError } from '../lib/errors.js';
import { chatService, RateLimitError, type ChatService } from '../services/chat.service.js';

function parseMatchId(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^[a-zA-Z0-9_-]{1,64}$/.test(value)) {
    throw new AppError('Invalid match ID format', 400, 'INVALID_MATCH_ID');
  }
  return value;
}

export function createChatController(service: ChatService = chatService) {
  return {
    async sendMessage(req: Request, res: Response): Promise<void> {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'AUTH_REQUIRED');
      }
      const matchId = parseMatchId(req.params.id);
      const input = SendChatMessageRequestSchema.parse(req.body);

      try {
        const message = await service.sendMessage(matchId, req.user.id, input.text);
        res.status(201).json({ message });
      } catch (err) {
        if (err instanceof RateLimitError) {
          res.setHeader('Retry-After', String(err.retryAfterSeconds));
        }
        throw err;
      }
    },
  };
}

export const chatController = createChatController();
