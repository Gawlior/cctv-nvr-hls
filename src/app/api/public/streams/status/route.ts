import { NextRequest } from "next/server";
import { fail, getClientIp, handleApiError, ok } from "@/lib/http";
import { applyRateLimitHeaders, checkRateLimit } from "@/server/rate-limit";
import { ensureStatusWorker, getStatusSnapshot } from "@/server/status/camera-status";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const STATUS_RATE_LIMIT = 600;
const STATUS_RATE_WINDOW_MS = 60_000;

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`public:streams:status:${ip}`, STATUS_RATE_LIMIT, STATUS_RATE_WINDOW_MS);
    if (!rate.allowed) {
      const res = fail(
        "Terlalu banyak permintaan. Silakan coba lagi beberapa saat lagi.",
        429,
        "RATE_LIMITED",
      );
      applyRateLimitHeaders(res.headers, rate, STATUS_RATE_LIMIT, true);
      return res;
    }

    ensureStatusWorker();
    const res = ok(getStatusSnapshot());
    applyRateLimitHeaders(res.headers, rate, STATUS_RATE_LIMIT);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
