/**
 * Tiny in-memory rate limiter for screening lookups.
 * Best-effort only (per process); fails closed when the budget is exhausted.
 */

export class RateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RateLimitError";
  }
}

type Bucket = {
  count: number;
  windowStartedAt: number;
};

const buckets = new Map<string, Bucket>();

export type RateLimitOptions = {
  /** Max requests per window. */
  limit: number;
  /** Window length in ms. */
  windowMs: number;
  /** Override clock (tests). */
  now?: () => number;
};

const DEFAULTS: RateLimitOptions = {
  limit: 30,
  windowMs: 60_000,
};

/**
 * Consume one unit for `key`. Throws RateLimitError when over budget.
 */
export function consumeRateLimit(
  key: string,
  options: Partial<RateLimitOptions> = {},
): void {
  const limit = options.limit ?? DEFAULTS.limit;
  const windowMs = options.windowMs ?? DEFAULTS.windowMs;
  const now = (options.now ?? Date.now)();

  const existing = buckets.get(key);
  if (!existing || now - existing.windowStartedAt >= windowMs) {
    buckets.set(key, { count: 1, windowStartedAt: now });
    return;
  }

  if (existing.count >= limit) {
    throw new RateLimitError(
      "Too many screening lookups from this network. Wait a minute and try again.",
    );
  }

  existing.count += 1;
}

/** Test helper — clear all buckets. */
export function resetRateLimits(): void {
  buckets.clear();
}
