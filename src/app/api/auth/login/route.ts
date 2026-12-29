import { NextRequest } from "next/server";
import { setSessionCookie, signSession, verifyPassword } from "@/lib/auth";
import { fail, getClientIp, handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validation";
import { logAccess } from "@/server/audit/log";
import { toSessionUser } from "@/server/auth/guard";
import { applyRateLimitHeaders, checkRateLimit } from "@/server/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const LOGIN_RATE_LIMIT = 20;
const LOGIN_RATE_WINDOW_MS = 60_000;

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`auth:login:${ip}`, LOGIN_RATE_LIMIT, LOGIN_RATE_WINDOW_MS);
    if (!rate.allowed) {
      const res = fail(
        "Terlalu banyak percobaan login. Silakan coba lagi beberapa saat lagi.",
        429,
        "RATE_LIMITED",
      );
      applyRateLimitHeaders(res.headers, rate, LOGIN_RATE_LIMIT, true);
      return res;
    }

    const body = await parseJsonBody(req);
    const input = loginSchema.parse(body);
    const email = input.email.trim().toLowerCase();

    const user = await prisma.user.findUnique({ where: { email } });
    const passwordValid = user ? await verifyPassword(input.password, user.password) : false;

    if (!user || !passwordValid) {
      const res = fail("Email atau password salah", 401, "INVALID_CREDENTIALS");
      applyRateLimitHeaders(res.headers, rate, LOGIN_RATE_LIMIT);
      return res;
    }

    const sessionUser = toSessionUser(user);
    const token = await signSession(sessionUser);

    await logAccess(req, sessionUser, "auth.login", user.id);

    const res = ok({ user: sessionUser, token });
    setSessionCookie(res, token);
    applyRateLimitHeaders(res.headers, rate, LOGIN_RATE_LIMIT);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
