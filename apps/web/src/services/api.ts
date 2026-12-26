import { HealthResponseSchema, type HealthResponse } from '@krikbuzz/shared';
import { webEnv } from '../config/env';

const REQUEST_TIMEOUT_MS = 6000;

export async function fetchApiHealth(): Promise<HealthResponse> {
  const endpoint = `${webEnv.apiBaseUrl}/api/health`;

  const response = await fetch(endpoint, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`API returned HTTP ${response.status}`);
  }

  const json: unknown = await response.json();
  const parsed = HealthResponseSchema.safeParse(json);

  if (!parsed.success) {
    throw new Error('Unexpected health check response payload');
  }

  return parsed.data;
}
