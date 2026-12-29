import { beforeEach, describe, expect, it } from "vitest";
import {
  applyRateLimitHeaders,
  checkRateLimit,
  resetRateLimit,
} from "@/server/rate-limit";

describe("rate limit (fixed window)", () => {
  beforeEach(() => {
    resetRateLimit();
  });

  it("allows up to limit then blocks with retryAfter", () => {
    const key = "test:key";
    const first = checkRateLimit(key, 3, 60_000);
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(2);

    expect(checkRateLimit(key, 3, 60_000).remaining).toBe(1);
    expect(checkRateLimit(key, 3, 60_000).remaining).toBe(0);

    const blocked = checkRateLimit(key, 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("tracks keys independently", () => {
    checkRateLimit("a", 1, 60_000);
    expect(checkRateLimit("a", 1, 60_000).allowed).toBe(false);
    expect(checkRateLimit("b", 1, 60_000).allowed).toBe(true);
  });

  it("resets when window expires", async () => {
    const key = "short-window";
    expect(checkRateLimit(key, 1, 20).allowed).toBe(true);
    expect(checkRateLimit(key, 1, 20).allowed).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 35));
    expect(checkRateLimit(key, 1, 20).allowed).toBe(true);
  });

  it("applies rate limit headers and Retry-After when blocked", () => {
    const headers = new Headers();
    applyRateLimitHeaders(
      headers,
      { allowed: false, remaining: 0, retryAfterSeconds: 42 },
      20,
      true,
    );
    expect(headers.get("X-RateLimit-Limit")).toBe("20");
    expect(headers.get("X-RateLimit-Remaining")).toBe("0");
    expect(headers.get("Retry-After")).toBe("42");
    expect(Number(headers.get("X-RateLimit-Reset"))).toBeGreaterThan(
      Math.floor(Date.now() / 1000),
    );
  });
});
