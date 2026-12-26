export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

export interface SlidingWindowRateLimiter {
  consume(key: string, nowMs?: number): RateLimitResult;
  reset(key?: string): void;
}

/**
 * Concurrency-safe, process-local sliding-window rate limiter.
 *
 * Because check + record run synchronously with no `await` gap on Node's
 * single-threaded event loop, concurrent HTTP requests cannot bypass the limit.
 *
 * Limitation: state is process-local (suited for the current single-instance
 * deployment without Redis). Multi-instance deployments would need a shared store.
 */
export function createSlidingWindowRateLimiter(options: {
  maxRequests: number;
  windowMs: number;
}): SlidingWindowRateLimiter {
  const { maxRequests, windowMs } = options;
  const buckets = new Map<string, number[]>();
  let callsSincePrune = 0;

  function pruneExpiredKeys(nowMs: number): void {
    const cutoff = nowMs - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else if (fresh.length !== timestamps.length) {
        buckets.set(key, fresh);
      }
    }
  }

  return {
    consume(key, nowMs = Date.now()) {
      callsSincePrune += 1;
      if (callsSincePrune >= 200) {
        callsSincePrune = 0;
        pruneExpiredKeys(nowMs);
      }

      const cutoff = nowMs - windowMs;
      const existing = buckets.get(key) ?? [];
      const active = existing.filter((ts) => ts > cutoff);

      if (active.length >= maxRequests) {
        buckets.set(key, active);
        const oldest = active[0] ?? nowMs;
        const retryAfterMs = Math.max(1, oldest + windowMs - nowMs);
        return {
          allowed: false,
          remaining: 0,
          retryAfterMs,
        };
      }

      active.push(nowMs);
      buckets.set(key, active);
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - active.length),
        retryAfterMs: 0,
      };
    },

    reset(key) {
      if (key !== undefined) {
        buckets.delete(key);
      } else {
        buckets.clear();
      }
    },
  };
}
