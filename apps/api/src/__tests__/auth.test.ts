import { AuthResponseSchema, type UserRole } from '@krikbuzz/shared';
import { Prisma } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';
import {
  hashPassword,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from '../lib/auth.js';
import {
  createAuthenticateMiddleware,
  requireAdmin,
  requireFanOrAdmin,
} from '../middleware/auth.js';
import { errorHandler } from '../middleware/errorHandler.js';
import type { CreateUserData, UserRecord, UserRepository } from '../repositories/user.repository.js';
import { createAuthService } from '../services/auth.service.js';

const TEST_JWT_SECRET = 'test-only-jwt-secret-key-at-least-32-chars!!';
const TEST_BCRYPT_ROUNDS = 10;

function createInMemoryUserRepository(initial: UserRecord[] = []): UserRepository & {
  records: UserRecord[];
} {
  const records = [...initial];
  let seq = records.length;

  return {
    records,
    async findByEmail(email: string) {
      return records.find((u) => u.email === email) ?? null;
    },
    async findById(id: string) {
      return records.find((u) => u.id === id) ?? null;
    },
    async create(data: CreateUserData) {
      if (records.some((u) => u.email === data.email)) {
        throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '6.19.3',
        });
      }
      seq += 1;
      const now = new Date();
      const record: UserRecord = {
        id: `user-${seq}`,
        name: data.name,
        email: data.email,
        passwordHash: data.passwordHash,
        role: data.role,
        createdAt: now,
        updatedAt: now,
      };
      records.push(record);
      return record;
    },
    async updateName(id: string, name: string) {
      const target = records.find((u) => u.id === id);
      if (!target) {
        throw new Error('Not found');
      }
      target.name = name;
      target.updatedAt = new Date();
      return target;
    },
  };
}

function buildTestHarness(initialUsers: UserRecord[] = []) {
  const repo = createInMemoryUserRepository(initialUsers);
  const jwtConfig = {
    secret: TEST_JWT_SECRET,
    expiresIn: '1h',
    bcryptRounds: TEST_BCRYPT_ROUNDS,
  };
  const service = createAuthService(repo, jwtConfig);
  const app = createApp({ authService: service, matchRouterOptions: { jwtConfig } });
  return { app, repo, service, jwtConfig };
}

describe('Password hashing utilities', () => {
  it('hashes passwords with bcrypt and verifies matching/non-matching values', async () => {
    const raw = 'StrongPass!123';
    const hash = await hashPassword(raw, TEST_BCRYPT_ROUNDS);

    expect(hash).not.toBe(raw);
    expect(hash).toMatch(/^\$2[aby]\$/);
    await expect(verifyPassword(raw, hash)).resolves.toBe(true);
    await expect(verifyPassword('WrongPass!123', hash)).resolves.toBe(false);
  });
});

describe('POST /api/auth/signup', () => {
  it('creates a fan account, normalizes email, hashes password, and never returns passwordHash', async () => {
    const { app, repo } = buildTestHarness();

    const response = await request(app).post('/api/auth/signup').send({
      name: '  Aarav Sharma  ',
      email: '  Aarav.Sharma@Example.COM ',
      password: 'CricketPassword!123',
      role: 'admin', // Attempted role escalation must be ignored
    });

    expect(response.status).toBe(201);
    const parsed = AuthResponseSchema.parse(response.body);
    expect(parsed.user.email).toBe('aarav.sharma@example.com');
    expect(parsed.user.name).toBe('Aarav Sharma');
    expect(parsed.user.role).toBe('fan');
    expect(response.body.user).not.toHaveProperty('passwordHash');
    expect(response.body.user).not.toHaveProperty('password_hash');
    expect(response.body.user).not.toHaveProperty('password');

    const stored = repo.records[0];
    expect(stored).toBeDefined();
    expect(stored?.role).toBe('fan');
    expect(stored?.passwordHash).not.toBe('CricketPassword!123');
    await expect(verifyPassword('CricketPassword!123', stored!.passwordHash)).resolves.toBe(true);

    const claims = verifyAccessToken(parsed.token, { secret: TEST_JWT_SECRET });
    expect(claims).toEqual({
      id: parsed.user.id,
      email: 'aarav.sharma@example.com',
      role: 'fan',
    });
  });

  it('rejects duplicate email regardless of casing with HTTP 409', async () => {
    const { app } = buildTestHarness();

    const first = await request(app).post('/api/auth/signup').send({
      name: 'Fan One',
      email: 'fan@example.com',
      password: 'CricketPassword!123',
    });
    expect(first.status).toBe(201);

    const second = await request(app).post('/api/auth/signup').send({
      name: 'Fan Duplicate',
      email: 'FAN@EXAMPLE.COM',
      password: 'AnotherPassword!123',
    });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('maps database unique constraint race (P2002) to HTTP 409', async () => {
    const racingRepo: UserRepository = {
      async findByEmail() {
        return null;
      },
      async findById() {
        return null;
      },
      async create() {
        throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '6.19.3',
        });
      },
      async updateName() {
        throw new Error('Not implemented');
      },
    };
    const service = createAuthService(racingRepo, {
      secret: TEST_JWT_SECRET,
      expiresIn: '1h',
      bcryptRounds: TEST_BCRYPT_ROUNDS,
    });
    const app = createApp({ authService: service });

    const response = await request(app).post('/api/auth/signup').send({
      name: 'Race User',
      email: 'race@example.com',
      password: 'CricketPassword!123',
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('rejects invalid email, short password, and short name with HTTP 400', async () => {
    const { app } = buildTestHarness();

    const response = await request(app).post('/api/auth/signup').send({
      name: 'A',
      email: 'not-an-email',
      password: 'short',
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.length).toBeGreaterThanOrEqual(3);
  });

  it('does not expose /api/auth/register', async () => {
    const { app } = buildTestHarness();
    const response = await request(app).post('/api/auth/register').send({
      name: 'Test',
      email: 'test@example.com',
      password: 'CricketPassword123',
    });

    expect(response.status).toBe(404);
  });
});

describe('POST /api/auth/login', () => {
  it('authenticates valid credentials case-insensitively and hides passwordHash', async () => {
    const { app } = buildTestHarness();

    await request(app).post('/api/auth/signup').send({
      name: 'Virat Fan',
      email: 'virat.fan@example.com',
      password: 'CoverDrivePassword!99',
    });

    const response = await request(app).post('/api/auth/login').send({
      email: '  VIRAT.FAN@example.com ',
      password: 'CoverDrivePassword!99',
    });

    expect(response.status).toBe(200);
    const parsed = AuthResponseSchema.parse(response.body);
    expect(parsed.user.email).toBe('virat.fan@example.com');
    expect(parsed.user.role).toBe('fan');
    expect(response.body.user).not.toHaveProperty('passwordHash');
    expect(response.body.user).not.toHaveProperty('password_hash');
  });

  it('returns identical generic 401 error for unknown email and wrong password', async () => {
    const { app } = buildTestHarness();

    await request(app).post('/api/auth/signup').send({
      name: 'Existing User',
      email: 'existing@example.com',
      password: 'CorrectPassword!123',
    });

    const wrongPassword = await request(app).post('/api/auth/login').send({
      email: 'existing@example.com',
      password: 'WrongPassword!123',
    });
    const unknownEmail = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'WrongPassword!123',
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
  });
});

describe('JWT middleware and role authorization', () => {
  function createProtectedTestApp() {
    const app = express();
    const authenticate = createAuthenticateMiddleware({ secret: TEST_JWT_SECRET });

    app.get('/fan-or-admin', authenticate, requireFanOrAdmin, (req, res) => {
      res.status(200).json({ user: req.user });
    });
    app.get('/admin-only', authenticate, requireAdmin, (req, res) => {
      res.status(200).json({ user: req.user });
    });
    app.use(errorHandler);
    return app;
  }

  function makeToken(role: UserRole, expiresIn = '1h'): string {
    return signAccessToken(
      { id: `${role}-id-1`, email: `${role}@example.com`, role },
      { secret: TEST_JWT_SECRET, expiresIn },
    );
  }

  it('rejects missing and malformed Authorization headers', async () => {
    const app = createProtectedTestApp();

    const missing = await request(app).get('/fan-or-admin');
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('AUTH_REQUIRED');

    const malformed = await request(app)
      .get('/fan-or-admin')
      .set('Authorization', 'Basic abcdef');
    expect(malformed.status).toBe(401);
    expect(malformed.body.error.code).toBe('INVALID_AUTH_HEADER');
  });

  it('rejects invalid, tampered, and alg:none tokens', async () => {
    const app = createProtectedTestApp();

    const invalid = await request(app)
      .get('/fan-or-admin')
      .set('Authorization', 'Bearer not.a.valid.jwt');
    expect(invalid.status).toBe(401);
    expect(invalid.body.error.code).toBe('INVALID_TOKEN');

    const unsignedToken = jwt.sign(
      { email: 'admin@example.com', role: 'admin' },
      '',
      { algorithm: 'none', subject: 'spoof-id' },
    );
    const unsigned = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${unsignedToken}`);
    expect(unsigned.status).toBe(401);
    expect(unsigned.body.error.code).toBe('INVALID_TOKEN');
  });

  it('rejects expired JWT with TOKEN_EXPIRED', async () => {
    const app = createProtectedTestApp();
    const expired = jwt.sign(
      { email: 'fan@example.com', role: 'fan' },
      TEST_JWT_SECRET,
      {
        algorithm: 'HS256',
        subject: 'fan-id-1',
        expiresIn: -10,
      },
    );

    const response = await request(app)
      .get('/fan-or-admin')
      .set('Authorization', `Bearer ${expired}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('enforces fan and admin role boundaries server-side', async () => {
    const app = createProtectedTestApp();
    const fanToken = makeToken('fan');
    const adminToken = makeToken('admin');

    const fanOnShared = await request(app)
      .get('/fan-or-admin')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanOnShared.status).toBe(200);
    expect(fanOnShared.body.user.role).toBe('fan');

    const fanOnAdmin = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanOnAdmin.status).toBe(403);
    expect(fanOnAdmin.body.error.code).toBe('FORBIDDEN');

    const adminOnAdmin = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminOnAdmin.status).toBe(200);
    expect(adminOnAdmin.body.user.role).toBe('admin');
  });

  it('enforces strong JWT_SECRET in production and fails closed when missing', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        PORT: '4000',
        FRONTEND_URL: 'https://krikbuzz.example.com',
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
        JWT_SECRET: 'too-short-secret-1234',
      }),
    ).toThrow(/at least 32 characters/);

    expect(() =>
      signAccessToken({ id: 'u1', email: 'u1@example.com', role: 'fan' }, { secret: '' }),
    ).toThrow(/not properly configured/);
  });
});

describe('GET and PATCH /api/auth/me', () => {
  it('requires authentication and never exposes passwordHash', async () => {
    const { app } = buildTestHarness();

    const unauthGet = await request(app).get('/api/auth/me');
    expect(unauthGet.status).toBe(401);

    const unauthPatch = await request(app).patch('/api/auth/me').send({ name: 'New Name' });
    expect(unauthPatch.status).toBe(401);

    const signup = await request(app).post('/api/auth/signup').send({
      name: 'Rohit Fan',
      email: 'rohit.fan@example.com',
      password: 'ValidPassword!123',
    });
    const token = signup.body.token as string;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.name).toBe('Rohit Fan');
    expect(meRes.body.user.email).toBe('rohit.fan@example.com');
    expect(meRes.body.user.role).toBe('fan');
    expect(meRes.body.user).not.toHaveProperty('passwordHash');
  });

  it('updates display name only and rejects invalid names or role escalation attempts', async () => {
    const { app } = buildTestHarness();

    const signup = await request(app).post('/api/auth/signup').send({
      name: 'Initial Fan',
      email: 'initial@example.com',
      password: 'ValidPassword!123',
    });
    const token = signup.body.token as string;

    const invalid = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: ' ' });
    expect(invalid.status).toBe(400);

    const updated = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: '  Updated Fan Name  ',
        role: 'admin',
        email: 'hacker@example.com',
      });
    expect(updated.status).toBe(200);
    expect(updated.body.user.name).toBe('Updated Fan Name');
    expect(updated.body.user.role).toBe('fan');
    expect(updated.body.user.email).toBe('initial@example.com');
    expect(updated.body.user).not.toHaveProperty('passwordHash');
  });
});

describe('Strong password policy, rememberMe expiry, forgot-password, and contact', () => {
  it('rejects weak passwords missing special character or length < 12', async () => {
    const { app } = buildTestHarness();
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Weak Pass',
      email: 'weak@example.com',
      password: 'SimplePassword123',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('issues 30d token when rememberMe is true and shorter token when false', async () => {
    const { app } = buildTestHarness();
    await request(app).post('/api/auth/signup').send({
      name: 'Session Fan',
      email: 'session@example.com',
      password: 'StrongPassword!123',
    });

    const shortRes = await request(app).post('/api/auth/login').send({
      email: 'session@example.com',
      password: 'StrongPassword!123',
      rememberMe: false,
    });
    const longRes = await request(app).post('/api/auth/login').send({
      email: 'session@example.com',
      password: 'StrongPassword!123',
      rememberMe: true,
    });

    expect(shortRes.status).toBe(200);
    expect(longRes.status).toBe(200);
    expect(shortRes.body.expiresIn).toBe('1h');
    expect(longRes.body.expiresIn).toBe('30d');

    const shortDecoded = jwt.decode(shortRes.body.token) as { exp: number; iat: number };
    const longDecoded = jwt.decode(longRes.body.token) as { exp: number; iat: number };
    expect(longDecoded.exp - longDecoded.iat).toBeGreaterThan(29 * 86_400);
    expect(shortDecoded.exp - shortDecoded.iat).toBeLessThanOrEqual(3_600);
  });

  it('returns honest 503 for forgot-password and contact when no email provider is configured', async () => {
    const { app } = buildTestHarness();

    const forgot = await request(app).post('/api/auth/forgot-password').send({
      email: 'nobody@example.com',
    });
    expect(forgot.status).toBe(503);
    expect(forgot.body.error.code).toBe('EMAIL_PROVIDER_NOT_CONFIGURED');

    const invalidContact = await request(app).post('/api/contact').send({
      name: 'A',
      email: 'bad',
      subject: 'Hi',
      message: 'short',
    });
    expect(invalidContact.status).toBe(400);

    const contact = await request(app).post('/api/contact').send({
      name: 'Test Fan',
      email: 'fan@example.com',
      subject: 'Scorecard question',
      message: 'Checking how live scorecards are updated on KrikBuzz.',
    });
    expect(contact.status).toBe(503);
    expect(contact.body.error.code).toBe('EMAIL_PROVIDER_NOT_CONFIGURED');
  });
});
