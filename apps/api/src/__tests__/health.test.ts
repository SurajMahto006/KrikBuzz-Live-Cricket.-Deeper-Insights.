import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createApp } from '../app.js';
import { parseAllowedOrigins, parseEnv } from '../config/env.js';
import { attachWebSocketServer } from '../ws/server.js';

describe('GET /api/health', () => {
  it('returns HTTP 200 with exact {"status":"ok"} JSON body', async () => {
    const app = createApp();
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.text).toBe('{"status":"ok"}');
    expect(response.body).toEqual({ status: 'ok' });
  });
});

describe('Error handling', () => {
  it('returns 404 structured JSON for unknown routes', async () => {
    const app = createApp();
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found: GET /api/does-not-exist',
      },
    });
  });

  it('returns 400 for malformed JSON request body', async () => {
    const app = createApp();
    const response = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{bad-json');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });
});

describe('Environment validation', () => {
  it('allows missing GEMINI_API_KEY and DATABASE_URL in development', () => {
    const parsed = parseEnv({
      NODE_ENV: 'development',
      PORT: '4000',
      FRONTEND_URL: 'http://localhost:5173',
    });

    expect(parsed.PORT).toBe(4000);
    expect(parsed.GEMINI_API_KEY).toBeUndefined();
    expect(parsed.DATABASE_URL).toBeUndefined();
  });

  it('rejects missing DATABASE_URL and JWT_SECRET in production', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        PORT: '4000',
        FRONTEND_URL: 'https://krikbuzz.example.com',
      }),
    ).toThrow(/DATABASE_URL, JWT_SECRET/);
  });

  it('parses comma-separated FRONTEND_URL origins and enforces CORS allowlist', async () => {
    const origins = parseAllowedOrigins(
      'https://krikbuzz.example.com/, http://localhost:5173 ',
    );
    expect(origins).toEqual(['https://krikbuzz.example.com', 'http://localhost:5173']);

    const app = createApp({ allowedOrigins: origins });

    const allowed = await request(app)
      .get('/api/health')
      .set('Origin', 'https://krikbuzz.example.com');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('https://krikbuzz.example.com');

    const blocked = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');
    expect(blocked.status).toBe(200);
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('Native WebSocket /ws endpoint foundation', () => {
  it('accepts standard WebSocket connections with matchId and since params', async () => {
    const app = createApp();
    const server = createServer(app);
    const wsHub = attachWebSocketServer(server);

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;

    const message = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=match-1&since=12`);
      ws.on('message', (data) => {
        ws.close();
        resolve(JSON.parse(data.toString()) as Record<string, unknown>);
      });
      ws.on('error', reject);
    });

    expect(message.type).toBe('connection.ack');
    expect(message.matchId).toBe('match-1');
    expect(message.seq).toBe(12);
    expect(message.payload).toEqual({ status: 'connected', since: 12 });

    await wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});
