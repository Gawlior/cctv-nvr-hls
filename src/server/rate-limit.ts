/**
 * Rate limiter in-memory fixed-window per key.
 *
 * Catatan: state disimpan di memori proses (cukup untuk single-instance /
 * development). Untuk deployment multi-instance, ganti backing store dengan
 * Redis atau sejenisnya tanpa mengubah signature `checkRateLimit`.
 */

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  /** Detik sampai window berjalan saat ini berakhir (dipakai untuk Retry-After / X-RateLimit-Reset). */
  retryAfterSeconds: number;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

interface RateLimitStore {
  buckets: Map<string, RateLimitEntry>;
  lastSweepAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  __cctvRateLimitStore?: RateLimitStore;
};

const SWEEP_INTERVAL_MS = 60_000;

function getStore(): RateLimitStore {
  if (!globalForRateLimit.__cctvRateLimitStore) {
    globalForRateLimit.__cctvRateLimitStore = {
      buckets: new Map<string, RateLimitEntry>(),
      lastSweepAt: 0,
    };
  }
  return globalForRateLimit.__cctvRateLimitStore;
}

function sweepExpired(store: RateLimitStore, now: number): void {
  if (now - store.lastSweepAt < SWEEP_INTERVAL_MS) return;
  store.lastSweepAt = now;
  for (const [key, entry] of store.buckets) {
    if (entry.resetAt <= now) store.buckets.delete(key);
  }
}

/**
 * Cek dan tambah hitungan untuk sebuah key dalam fixed window.
 * - `allowed: false` bila kuota window sudah habis (HTTP 429).
 * - `remaining` sisa kuota pada window berjalan.
 * - `retryAfterSeconds` detik sampai window reset.
 */
export function checkRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const store = getStore();
  sweepExpired(store, now);

  let entry = store.buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    store.buckets.set(key, entry);
  }

  const secondsUntilReset = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

  if (entry.count >= limit) {
    return { allowed: false, remaining: 0, retryAfterSeconds: secondsUntilReset };
  }

  entry.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - entry.count),
    retryAfterSeconds: secondsUntilReset,
  };
}

/** Set header rate limit standar pada response. */
export function applyRateLimitHeaders(
  headers: Headers,
  result: RateLimitResult,
  limit: number,
  blocked = false,
): void {
  headers.set("X-RateLimit-Limit", String(limit));
  headers.set("X-RateLimit-Remaining", String(result.remaining));
  headers.set("X-RateLimit-Reset", String(Math.floor(Date.now() / 1000) + result.retryAfterSeconds));
  headers.set("Cache-Control", "no-store");
  if (blocked || !result.allowed) {
    headers.set("Retry-After", String(Math.max(1, result.retryAfterSeconds)));
  }
}

/** Reset store (untuk unit test). Tanpa argumen menghapus semua bucket. */
export function resetRateLimit(key?: string): void {
  const store = getStore();
  if (key === undefined) {
    store.buckets.clear();
    return;
  }
  store.buckets.delete(key);
}
