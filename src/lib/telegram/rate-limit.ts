/**
 * Per-user sliding-window rate limiter for the Telegram webhook.
 *
 * In-memory by design: each serverless instance enforces a local ceiling to
 * absorb spam bursts without requiring shared infrastructure.
 */

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterMs: number;
}

export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX_UPDATES = 30;
const MAX_TRACKED_KEYS = 2_000;

const buckets = new Map<string, number[]>();

function pruneAll(now: number): void {
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  for (const [key, timestamps] of buckets) {
    const fresh = timestamps.filter((timestamp) => timestamp > cutoff);
    if (fresh.length === 0) buckets.delete(key);
    else buckets.set(key, fresh);
  }
}

export function checkRateLimit(
  key: string,
  now = Date.now(),
): RateLimitDecision {
  if (buckets.size > MAX_TRACKED_KEYS) pruneAll(now);

  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const existing = buckets.get(key) ?? [];
  const fresh = existing.filter((timestamp) => timestamp > cutoff);

  if (fresh.length >= RATE_LIMIT_MAX_UPDATES) {
    const oldest = fresh[0] ?? now;
    buckets.set(key, fresh);
    return {
      allowed: false,
      limit: RATE_LIMIT_MAX_UPDATES,
      remaining: 0,
      retryAfterMs: Math.max(0, oldest + RATE_LIMIT_WINDOW_MS - now),
    };
  }

  fresh.push(now);
  buckets.set(key, fresh);
  return {
    allowed: true,
    limit: RATE_LIMIT_MAX_UPDATES,
    remaining: RATE_LIMIT_MAX_UPDATES - fresh.length,
    retryAfterMs: 0,
  };
}

/** Test helper: wipe all rate-limit buckets. */
export function resetRateLimits(): void {
  buckets.clear();
}
