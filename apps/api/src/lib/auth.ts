import { UserRoleSchema, type UserRole } from '@krikbuzz/shared';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

const TokenPayloadSchema = z.object({
  sub: z.string().min(1),
  email: z.string().email(),
  role: UserRoleSchema,
});

export interface VerifiedTokenPayload {
  id: string;
  email: string;
  role: UserRole;
}

export interface JwtConfig {
  secret?: string;
  expiresIn?: string;
  bcryptRounds?: number;
}

let cachedDummyHash: { rounds: number; hash: string } | null = null;

function requireJwtSecret(overrideSecret?: string): string {
  const secret = overrideSecret ?? env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new AppError('Authentication service is not properly configured', 500, 'AUTH_CONFIG_ERROR');
  }
  return secret;
}

export async function hashPassword(
  password: string,
  rounds: number = env.BCRYPT_ROUNDS,
): Promise<string> {
  return bcrypt.hash(password, rounds);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

/**
 * Provides a cached bcrypt hash used on unknown-email login attempts
 * so response timing stays closer to real password checks.
 */
export async function getDummyPasswordHash(rounds: number = env.BCRYPT_ROUNDS): Promise<string> {
  if (!cachedDummyHash || cachedDummyHash.rounds !== rounds) {
    cachedDummyHash = {
      rounds,
      hash: await bcrypt.hash('invalid-password-timing-guard', rounds),
    };
  }
  return cachedDummyHash.hash;
}

export function signAccessToken(
  user: { id: string; email: string; role: UserRole },
  config: JwtConfig = {},
): string {
  const secret = requireJwtSecret(config.secret);
  const expiresIn = (config.expiresIn ?? env.JWT_EXPIRES_IN) as SignOptions['expiresIn'];

  return jwt.sign(
    {
      email: user.email,
      role: user.role,
    },
    secret,
    {
      algorithm: 'HS256',
      subject: user.id,
      expiresIn,
    },
  );
}

export function verifyAccessToken(token: string, config: JwtConfig = {}): VerifiedTokenPayload {
  const secret = requireJwtSecret(config.secret);

  let decoded: unknown;
  try {
    decoded = jwt.verify(token, secret, {
      algorithms: ['HS256'],
    });
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new AppError('Authentication token has expired', 401, 'TOKEN_EXPIRED');
    }
    throw new AppError('Invalid authentication token', 401, 'INVALID_TOKEN');
  }

  const parsed = TokenPayloadSchema.safeParse(decoded);
  if (!parsed.success) {
    throw new AppError('Invalid authentication token', 401, 'INVALID_TOKEN');
  }

  return {
    id: parsed.data.sub,
    email: parsed.data.email,
    role: parsed.data.role,
  };
}
