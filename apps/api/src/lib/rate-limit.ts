export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  check(key: string, nowMs: number = Date.now()): RateLimitResult {
    const cutoff = nowMs - this.windowMs;
    const prev = this.hits.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? nowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.hits.set(key, active);
      return { allowed: false, retryAfterSeconds };
    }

    active.push(nowMs);
    this.hits.set(key, active);

    // Opportunistic bounded cleanup so memory stays small in long-running processes.
    if (this.hits.size > 5000) {
      for (const [k, timestamps] of this.hits) {
        const kept = timestamps.filter((ts) => ts > cutoff);
        if (kept.length === 0) this.hits.delete(k);
        else this.hits.set(k, kept);
      }
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }

  clear(): void {
    this.hits.clear();
  }
}
