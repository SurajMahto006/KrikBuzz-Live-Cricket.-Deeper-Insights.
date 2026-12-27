import cors from 'cors';
import express, { type Express } from 'express';
import { env, parseAllowedOrigins } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createApiRouter, type ApiRouterOptions } from './routes/index.js';

export interface CreateAppOptions extends ApiRouterOptions {
  /** Override allowed CORS origins (useful for unit tests). */
  allowedOrigins?: string[];
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const allowedOrigins = new Set(
    (options.allowedOrigins ?? parseAllowedOrigins(env.FRONTEND_URL)).map((origin) =>
      origin.replace(/\/+$/, ''),
    ),
  );

  app.disable('x-powered-by');
  app.use(
    cors({
      origin(origin, callback) {
        // Allow server-to-server requests, curl, and health probes with no Origin header.
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, '');
        if (allowedOrigins.has(normalized)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createApiRouter(options));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
