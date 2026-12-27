import {
  normalizeEmail,
  type AuthResponse,
  type LoginRequest,
  type PublicUser,
  type SignupRequest,
} from '@krikbuzz/shared';
import { Prisma } from '@prisma/client';
import {
  getDummyPasswordHash,
  hashPassword,
  signAccessToken,
  verifyPassword,
  type JwtConfig,
} from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import {
  prismaUserRepository,
  type UserRecord,
  type UserRepository,
} from '../repositories/user.repository.js';

export interface AuthService {
  signup(input: SignupRequest): Promise<AuthResponse>;
  login(input: LoginRequest): Promise<AuthResponse>;
  getProfile(userId: string): Promise<PublicUser>;
  updateProfileName(userId: string, name: string): Promise<PublicUser>;
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function isDuplicateEmailError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

export function createAuthService(
  userRepository: UserRepository = prismaUserRepository,
  jwtConfig: JwtConfig = {},
): AuthService {
  return {
    async signup(input) {
      const email = normalizeEmail(input.email);
      const existing = await userRepository.findByEmail(email);
      if (existing) {
        throw new AppError('An account with this email already exists', 409, 'EMAIL_ALREADY_EXISTS');
      }

      const passwordHash = await hashPassword(input.password, jwtConfig.bcryptRounds);

      let user: UserRecord;
      try {
        // Always assign `fan`; public signup must never accept a caller-supplied role.
        user = await userRepository.create({
          name: input.name.trim(),
          email,
          passwordHash,
          role: 'fan',
        });
      } catch (err) {
        if (isDuplicateEmailError(err)) {
          throw new AppError(
            'An account with this email already exists',
            409,
            'EMAIL_ALREADY_EXISTS',
          );
        }
        throw err;
      }

      const expiresIn = jwtConfig.expiresIn ?? '2h';
      const token = signAccessToken(
        { id: user.id, email: user.email, role: user.role },
        { ...jwtConfig, expiresIn },
      );

      return {
        token,
        user: toPublicUser(user),
        expiresIn,
      };
    },

    async login(input) {
      const email = normalizeEmail(input.email);
      const user = await userRepository.findByEmail(email);

      if (!user) {
        const dummyHash = await getDummyPasswordHash(jwtConfig.bcryptRounds);
        await verifyPassword(input.password, dummyHash);
        throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
      }

      const isValid = await verifyPassword(input.password, user.passwordHash);
      if (!isValid) {
        throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
      }

      // Real session expiry behavior: 30d when Remember me is checked, 2h (or configured default) otherwise.
      const expiresIn = input.rememberMe ? '30d' : (jwtConfig.expiresIn ?? '2h');
      const token = signAccessToken(
        { id: user.id, email: user.email, role: user.role },
        { ...jwtConfig, expiresIn },
      );

      return {
        token,
        user: toPublicUser(user),
        expiresIn,
      };
    },

    async getProfile(userId) {
      const user = await userRepository.findById(userId);
      if (!user) {
        throw new AppError('Account not found', 404, 'USER_NOT_FOUND');
      }
      return toPublicUser(user);
    },

    async updateProfileName(userId, name) {
      const existing = await userRepository.findById(userId);
      if (!existing) {
        throw new AppError('Account not found', 404, 'USER_NOT_FOUND');
      }
      const updated = await userRepository.updateName(userId, name.trim());
      return toPublicUser(updated);
    },
  };
}

export const authService: AuthService = createAuthService();
