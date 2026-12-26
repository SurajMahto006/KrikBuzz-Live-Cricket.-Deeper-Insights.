import type { UserRole } from '@krikbuzz/shared';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { verifyAccessToken, type JwtConfig } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';

function extractBearerToken(authorizationHeader: string | undefined): string {
  if (!authorizationHeader) {
    throw new AppError('Authentication required', 401, 'AUTH_REQUIRED');
  }

  const parts = authorizationHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0]?.toLowerCase() !== 'bearer' || !parts[1]) {
    throw new AppError('Invalid authorization header format', 401, 'INVALID_AUTH_HEADER');
  }

  return parts[1];
}

export function createAuthenticateMiddleware(jwtConfig: JwtConfig = {}): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const token = extractBearerToken(req.headers.authorization);
      const payload = verifyAccessToken(token, jwtConfig);
      req.user = {
        id: payload.id,
        email: payload.email,
        role: payload.role,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export const authenticate: RequestHandler = createAuthenticateMiddleware();

export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401, 'AUTH_REQUIRED'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError('You do not have permission to perform this action', 403, 'FORBIDDEN'));
      return;
    }

    next();
  };
}

export const requireAdmin: RequestHandler = requireRole('admin');
export const requireFanOrAdmin: RequestHandler = requireRole('fan', 'admin');
