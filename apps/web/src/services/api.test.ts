import { describe, expect, it } from 'vitest';
import { HealthResponseSchema } from '@krikbuzz/shared';

describe('Shared health schema contract', () => {
  it('accepts exact {"status":"ok"} payload', () => {
    expect(HealthResponseSchema.parse({ status: 'ok' })).toEqual({ status: 'ok' });
  });

  it('rejects unexpected status values', () => {
    expect(HealthResponseSchema.safeParse({ status: 'down' }).success).toBe(false);
  });
});
