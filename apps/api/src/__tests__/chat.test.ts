import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  CHAT_MESSAGE_MAX_LENGTH,
  SendChatMessageResponseSchema,
  WsChatMessageSchema,
  type ChatMessageDto,
} from '@krikbuzz/shared';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { createApp } from '../app.js';
import { signAccessToken } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { createSlidingWindowRateLimiter } from '../lib/rate-limiter.js';
import type { ChatRepository, CreateChatMessageData } from '../repositories/chat.repository.js';
import { createChatService } from '../services/chat.service.js';
import { createGeminiModerator, type ChatModerator } from '../services/moderation.service.js';
import { attachWebSocketServer } from '../ws/server.js';

const TEST_JWT_SECRET = 'chat-test-jwt-secret-at-least-32-characters!!';

function createMemoryChatRepo(validMatchIds = ['demo', 'other-match']) {
  const matchSet = new Set(validMatchIds);
  const messages: Array<CreateChatMessageData & { id: string; createdAt: Date }> = [];
  let seq = 0;

  const repository: ChatRepository = {
    async matchExists(matchId) {
      return matchSet.has(matchId);
    },
    async createMessage(data): Promise<ChatMessageDto> {
      if (!matchSet.has(data.matchId)) {
        throw new AppError(`Match not found: ${data.matchId}`, 404, 'MATCH_NOT_FOUND');
      }
      seq += 1;
      const now = new Date();
      messages.push({ ...data, id: `msg-${seq}`, createdAt: now });
      return {
        id: `msg-${seq}`,
        matchId: data.matchId,
        userId: data.userId,
        displayName: `Fan ${data.userId}`,
        text: data.text,
        createdAt: now.toISOString(),
      };
    },
  };

  return { repository, messages };
}

function makeStubModerator(
  behavior: (text: string) => Promise<{ decision: 'ALLOW'; source: string } | { decision: 'BLOCK'; reason: string; source: string }>,
): ChatModerator {
  return {
    isConfigured: true,
    providerName: 'stub',
    moderate: behavior,
  };
}

function tokenFor(id: string, role: 'fan' | 'admin') {
  return signAccessToken(
    { id, email: `${id}@private.example.com`, role },
    { secret: TEST_JWT_SECRET },
  );
}

describe('Chat moderation (Gemini & safe failure policy)', () => {
  it('blocks abusive content deterministically even when GEMINI_API_KEY is missing', async () => {
    const moderator = createGeminiModerator({ apiKey: '' });
    expect(moderator.isConfigured).toBe(false);

    const abusive = await moderator.moderate('you are a total asshole');
    expect(abusive.decision).toBe('BLOCK');
    expect(abusive.source).toBe('rule_filter');

    await expect(moderator.moderate('Great cover drive!')).rejects.toMatchObject({
      statusCode: 503,
      code: 'MODERATION_UNAVAILABLE',
    });
  });

  it('calls Gemini cleanly without PII or URL-leaked keys and handles ALLOW / BLOCK', async () => {
    const allowFetch = vi.fn<typeof fetch>(async (_input, init) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers['x-goog-api-key']).toBe('fake-key-for-test');
      expect(String(_input)).not.toContain('fake-key-for-test');
      const bodyStr = String(init?.body ?? '');
      expect(bodyStr).not.toContain('@');
      return new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: JSON.stringify({ decision: 'ALLOW', reason: 'Clean' }) }] } },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const allowMod = createGeminiModerator({ apiKey: 'fake-key-for-test', fetchImpl: allowFetch });
    const allowResult = await allowMod.moderate('What a magnificent six!');
    expect(allowResult).toEqual({ decision: 'ALLOW', source: 'gemini' });

    const blockFetch = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify({ decision: 'BLOCK', reason: 'Harassment' }) }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const blockMod = createGeminiModerator({ apiKey: 'fake-key-for-test', fetchImpl: blockFetch });
    const blockResult = await blockMod.moderate('leave this match forever you loser');
    expect(blockResult).toEqual({ decision: 'BLOCK', reason: 'Harassment', source: 'gemini' });
  });

  it('fails closed (503) on timeout, HTTP error, and malformed JSON', async () => {
    const timeoutFetch = vi.fn<typeof fetch>(async () => {
      const err = new Error('timed out');
      err.name = 'TimeoutError';
      throw err;
    });
    const timeoutMod = createGeminiModerator({ apiKey: 'fake-key', fetchImpl: timeoutFetch });
    await expect(timeoutMod.moderate('Nice bowling')).rejects.toMatchObject({
      statusCode: 503,
      code: 'MODERATION_UNAVAILABLE',
    });

    const errorFetch = vi.fn<typeof fetch>(async () => new Response('boom', { status: 500 }));
    const errorMod = createGeminiModerator({ apiKey: 'fake-key', fetchImpl: errorFetch });
    await expect(errorMod.moderate('Nice bowling')).rejects.toMatchObject({
      statusCode: 503,
      code: 'MODERATION_UNAVAILABLE',
    });

    const malformedFetch = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: '{not-json' }] } }] }),
          { status: 200 },
        ),
    );
    const malformedMod = createGeminiModerator({ apiKey: 'fake-key', fetchImpl: malformedFetch });
    await expect(malformedMod.moderate('Nice bowling')).rejects.toMatchObject({
      statusCode: 503,
      code: 'MODERATION_UNAVAILABLE',
    });
  });
});

describe('POST /api/matches/:id/chat', () => {
  function setup(options: { moderator?: ChatModerator } = {}) {
    const { repository, messages } = createMemoryChatRepo();
    const rateLimiter = createSlidingWindowRateLimiter({ maxRequests: 5, windowMs: 10_000 });
    const moderator =
      options.moderator ??
      makeStubModerator(async (text) => {
        if (text.toLowerCase().includes('abusive-token')) {
          return { decision: 'BLOCK', reason: 'Abusive content blocked', source: 'gemini' };
        }
        return { decision: 'ALLOW', source: 'gemini' };
      });
    const chatService = createChatService({ repository, moderator, rateLimiter });
    const broadcastSpy = vi.fn();
    chatService.setMessageListener(broadcastSpy);

    const app = createApp({
      matchRouterOptions: {
        jwtConfig: { secret: TEST_JWT_SECRET },
        chatService,
      },
    });
    return { app, messages, chatService, broadcastSpy, rateLimiter };
  }

  it('allows authenticated fans, rejects unauthenticated/admin/invalid/empty/oversized/unknown match', async () => {
    const { app, messages, broadcastSpy } = setup();
    const fanToken = tokenFor('fan-1', 'fan');

    const unauth = await request(app).post('/api/matches/demo/chat').send({ text: 'Hello' });
    expect(unauth.status).toBe(401);

    const adminRes = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${tokenFor('admin-1', 'admin')}`)
      .send({ text: 'Hello' });
    expect(adminRes.status).toBe(403);

    const empty = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: '    ' });
    expect(empty.status).toBe(400);

    const oversized = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'a'.repeat(CHAT_MESSAGE_MAX_LENGTH + 1) });
    expect(oversized.status).toBe(400);

    const unknownMatch = await request(app)
      .post('/api/matches/no-such-match/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Hello!' });
    expect(unknownMatch.status).toBe(404);

    const ok = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: '  Great shot!  ' });
    expect(ok.status).toBe(201);
    const parsed = SendChatMessageResponseSchema.parse(ok.body);
    expect(parsed.message.text).toBe('Great shot!');
    expect(parsed.message).not.toHaveProperty('email');
    expect(parsed.message).not.toHaveProperty('passwordHash');
    expect(messages).toHaveLength(1);
    expect(broadcastSpy).toHaveBeenCalledTimes(1);
  });

  it('blocks abusive content with 422 and neither persists nor broadcasts it', async () => {
    const { app, messages, broadcastSpy } = setup();

    const blocked = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${tokenFor('fan-1', 'fan')}`)
      .send({ text: 'this has abusive-token inside' });

    expect(blocked.status).toBe(422);
    expect(blocked.body.error.code).toBe('MESSAGE_REJECTED');
    expect(messages).toHaveLength(0);
    expect(broadcastSpy).not.toHaveBeenCalled();
  });

  it('does not persist or broadcast when moderation provider fails (503)', async () => {
    const failingMod = makeStubModerator(async () => {
      throw new AppError('Provider down', 503, 'MODERATION_UNAVAILABLE');
    });
    const { app, messages, broadcastSpy } = setup({ moderator: failingMod });

    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${tokenFor('fan-1', 'fan')}`)
      .send({ text: 'Lovely timing!' });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('MODERATION_UNAVAILABLE');
    expect(messages).toHaveLength(0);
    expect(broadcastSpy).not.toHaveBeenCalled();
  });

  it('enforces 5 messages per user per 10 seconds sequentially and under concurrency', async () => {
    const { app, messages } = setup();
    const fanToken = tokenFor('fan-rate', 'fan');

    // Fire 10 concurrent requests from the same user
    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        request(app)
          .post('/api/matches/demo/chat')
          .set('Authorization', `Bearer ${fanToken}`)
          .send({ text: `Cheer #${idx + 1}` }),
      ),
    );

    const okCount = responses.filter((r) => r.status === 201).length;
    const limited = responses.filter((r) => r.status === 429);

    expect(okCount).toBe(5);
    expect(limited).toHaveLength(5);
    expect(limited[0]?.body.error.code).toBe('RATE_LIMITED');
    expect(Number(limited[0]?.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(messages).toHaveLength(5);

    // Different user has an independent quota
    const otherUser = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${tokenFor('fan-other', 'fan')}`)
      .send({ text: 'Go India!' });
    expect(otherUser.status).toBe(201);
  });

  it('resets rate limiter slot after the 10-second window expires', () => {
    const limiter = createSlidingWindowRateLimiter({ maxRequests: 5, windowMs: 10_000 });
    const t0 = 1_000_000;
    for (let i = 0; i < 5; i += 1) {
      expect(limiter.consume('u1', t0 + i * 100).allowed).toBe(true);
    }
    expect(limiter.consume('u1', t0 + 5000).allowed).toBe(false);
    expect(limiter.consume('u1', t0 + 10_001).allowed).toBe(true);
  });

  it('broadcasts persisted chat messages ONLY to clients subscribed to the matching match', async () => {
    const { repository } = createMemoryChatRepo(['demo', 'other-match']);
    const chatService = createChatService({
      repository,
      moderator: makeStubModerator(async () => ({ decision: 'ALLOW', source: 'gemini' })),
    });
    const app = createApp({
      matchRouterOptions: {
        jwtConfig: { secret: TEST_JWT_SECRET },
        chatService,
      },
    });
    const server = createServer(app);
    const wsHub = attachWebSocketServer(server);
    chatService.setMessageListener((msg) => wsHub.broadcastChat(msg));

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;

    const demoClient = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo`);
    const otherClient = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=other-match`);

    const waitAck = (ws: WebSocket) =>
      new Promise<void>((resolve) => {
        ws.once('message', () => resolve());
      });
    await Promise.all([waitAck(demoClient), waitAck(otherClient)]);

    const demoMsgPromise = new Promise<Record<string, unknown>>((resolve) => {
      demoClient.once('message', (data) =>
        resolve(JSON.parse(data.toString()) as Record<string, unknown>),
      );
    });

    let otherReceivedChat = false;
    otherClient.on('message', () => {
      otherReceivedChat = true;
    });

    const postRes = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${tokenFor('fan-1', 'fan')}`)
      .send({ text: 'Massive six!' });
    expect(postRes.status).toBe(201);

    const frame = await demoMsgPromise;
    const parsed = WsChatMessageSchema.parse(frame);
    expect(parsed.type).toBe('chat');
    expect(parsed.matchId).toBe('demo');
    expect(parsed.message.text).toBe('Massive six!');
    expect(parsed.message.id).toBe(postRes.body.message.id);

    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(otherReceivedChat).toBe(false);

    demoClient.close();
    otherClient.close();
    await wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});
