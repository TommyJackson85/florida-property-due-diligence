import { describe, expect, it, beforeEach } from "vitest";
import {
  consumeRateLimit,
  RateLimitError,
  resetRateLimits,
} from "./rate-limit";

describe("consumeRateLimit", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("allows traffic under the limit", () => {
    for (let i = 0; i < 3; i++) {
      expect(() =>
        consumeRateLimit("test", { limit: 3, windowMs: 60_000 }),
      ).not.toThrow();
    }
  });

  it("blocks when the window is exhausted", () => {
    const opts = { limit: 2, windowMs: 60_000, now: () => 1_000 };
    consumeRateLimit("a", opts);
    consumeRateLimit("a", opts);
    expect(() => consumeRateLimit("a", opts)).toThrow(RateLimitError);
  });

  it("resets after the window elapses", () => {
    let now = 0;
    const opts = {
      limit: 1,
      windowMs: 100,
      now: () => now,
    };
    consumeRateLimit("b", opts);
    expect(() => consumeRateLimit("b", opts)).toThrow(RateLimitError);
    now = 150;
    expect(() => consumeRateLimit("b", opts)).not.toThrow();
  });
});
