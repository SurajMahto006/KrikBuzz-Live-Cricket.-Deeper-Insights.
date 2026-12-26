import type { ChatMessageDto } from '@krikbuzz/shared';
import { AppError } from '../lib/errors.js';
import {
  createSlidingWindowRateLimiter,
  type SlidingWindowRateLimiter,
} from '../lib/rate-limiter.js';
import { prismaChatRepository, type ChatRepository } from '../repositories/chat.repository.js';
import { defaultChatModerator, type ChatModerator } from './moderation.service.js';

export const CHAT_RATE_LIMIT_MAX_MESSAGES = 5;
export const CHAT_RATE_LIMIT_WINDOW_MS = 10_000;

export class RateLimitError extends AppError {
  public readonly retryAfterSeconds: number;

  constructor(retryAfterMs: number) {
    const seconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
    super(
      `Rate limit exceeded: maximum ${CHAT_RATE_LIMIT_MAX_MESSAGES} messages per 10 seconds`,
      429,
      'RATE_LIMITED',
    );
    this.retryAfterSeconds = seconds;
    Object.setPrototypeOf(this, RateLimitError.prototype);
  }
}

export type ChatBroadcastListener = (message: ChatMessageDto) => void;

export interface ChatService {
  sendMessage(matchId: string, userId: string, text: string): Promise<ChatMessageDto>;
  setMessageListener(listener: ChatBroadcastListener | null): void;
  readonly moderator: ChatModerator;
}

export interface ChatServiceOptions {
  repository?: ChatRepository;
  moderator?: ChatModerator;
  rateLimiter?: SlidingWindowRateLimiter;
}

export function createChatService(options: ChatServiceOptions = {}): ChatService {
  const repository = options.repository ?? prismaChatRepository;
  const moderator = options.moderator ?? defaultChatModerator;
  const rateLimiter =
    options.rateLimiter ??
    createSlidingWindowRateLimiter({
      maxRequests: CHAT_RATE_LIMIT_MAX_MESSAGES,
      windowMs: CHAT_RATE_LIMIT_WINDOW_MS,
    });

  let onMessageCommitted: ChatBroadcastListener | null = null;

  return {
    moderator,

    setMessageListener(listener) {
      onMessageCommitted = listener;
    },

    async sendMessage(matchId, userId, text) {
      const exists = await repository.matchExists(matchId);
      if (!exists) {
        throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
      }

      // Synchronous check-and-reserve: concurrent requests cannot bypass 5 msgs / 10s.
      const limit = rateLimiter.consume(userId);
      if (!limit.allowed) {
        throw new RateLimitError(limit.retryAfterMs);
      }

      // Every message MUST pass moderation before persistence or broadcast.
      const verdict = await moderator.moderate(text);
      if (verdict.decision === 'BLOCK') {
        throw new AppError(verdict.reason, 422, 'MESSAGE_REJECTED');
      }

      const message = await repository.createMessage({
        matchId,
        userId,
        text,
        moderationSource: verdict.source,
      });

      // Broadcast strictly AFTER the database transaction commits.
      if (onMessageCommitted) {
        try {
          onMessageCommitted(message);
        } catch (err) {
          console.error('[chat] Broadcast listener error:', err);
        }
      }

      return message;
    },
  };
}

export const chatService: ChatService = createChatService();
