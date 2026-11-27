/**
 * Bounded in-memory sliding-window rate limiter to protect AI and proxy endpoints from abuse.
 */
export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number = 25,
    private readonly windowMs: number = 60 * 1000,
    private readonly maxTrackedKeys: number = 500
  ) {}

  consume(key: string, now: number = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
    const windowStart = now - this.windowMs;
    const existing = (this.hits.get(key) ?? []).filter((ts) => ts > windowStart);

    if (existing.length >= this.maxRequests) {
      const oldest = existing[0] ?? now;
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - now);
      this.hits.set(key, existing);
      return { allowed: false, retryAfterSeconds: Math.ceil(retryAfterMs / 1000) };
    }

    if (!this.hits.has(key) && this.hits.size >= this.maxTrackedKeys) {
      const oldestKey = this.hits.keys().next().value;
      if (oldestKey !== undefined) {
        this.hits.delete(oldestKey);
      }
    }

    existing.push(now);
    this.hits.set(key, existing);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

/**
 * Extracts a bounded client identifier from Next.js request headers for rate limiting.
 */
export function getClientKeyFromHeaders(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const firstIp = forwarded.split(',')[0]?.trim();
    if (firstIp) return firstIp.slice(0, 64);
  }
  const realIp = headers.get('x-real-ip')?.trim();
  return realIp ? realIp.slice(0, 64) : 'local-client';
}
