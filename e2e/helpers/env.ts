import dotenv from 'dotenv';
import path from 'node:path';

/**
 * Loads `apps/api/.env` for isolated Prisma test seeding & cleanup without ever
 * printing or logging environment values.
 */
export function loadApiDatabaseEnv(): void {
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
  dotenv.config({ path: path.resolve(process.cwd(), 'apps', 'api', '.env') });

  if (!process.env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL is required for Playwright E2E fixture setup. Ensure apps/api/.env is configured.',
    );
  }
}

