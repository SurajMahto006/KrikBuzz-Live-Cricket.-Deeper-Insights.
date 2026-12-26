import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: '../../.env' });
dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(16).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function parseEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = EnvSchema.safeParse({
    NODE_ENV: raw.NODE_ENV,
    PORT: raw.PORT,
    FRONTEND_URL: raw.FRONTEND_URL,
    DATABASE_URL: raw.DATABASE_URL || undefined,
    JWT_SECRET: raw.JWT_SECRET || undefined,
    GEMINI_API_KEY: raw.GEMINI_API_KEY || undefined,
  });

  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${formatted}`);
  }

  const data = parsed.data;

  // Enforce strict credentials in production while letting Phase 1 dev/test boot without DB or Gemini keys.
  if (data.NODE_ENV === 'production') {
    const missing: string[] = [];
    if (!data.DATABASE_URL) missing.push('DATABASE_URL');
    if (!data.JWT_SECRET) missing.push('JWT_SECRET');
    if (missing.length > 0) {
      throw new Error(
        `Missing required production environment variables: ${missing.join(', ')}`,
      );
    }
  }

  return data;
}

export const env: AppEnv = parseEnv();
