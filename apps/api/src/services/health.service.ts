import type { HealthResponse } from '@krikbuzz/shared';

export const healthService = {
  getStatus(): HealthResponse {
    return { status: 'ok' };
  },
};
