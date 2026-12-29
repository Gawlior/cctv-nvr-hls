import { NextRequest } from "next/server";
import { decryptSecret } from "@/lib/crypto";
import { ApiError, fail, getClientIp, handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { buildRtspUrl, redactCredentials } from "@/lib/rtsp";
import { nvrTestSchema } from "@/lib/validation";
import { logAccess } from "@/server/audit/log";
import { requireSession } from "@/server/auth/guard";
import { probeRtsp } from "@/server/nvrs/rtsp-probe";
import { applyRateLimitHeaders, checkRateLimit } from "@/server/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const RTSP_TIMEOUT_MS = 4000;
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req, ["admin", "operator"]);
    const rate = checkRateLimit(
      `nvr:test:${session.id}:${getClientIp(req)}`,
      RATE_LIMIT,
      RATE_WINDOW_MS,
    );
    if (!rate.allowed) {
      const res = fail(
        "Terlalu banyak percobaan test koneksi. Coba lagi sebentar.",
        429,
        "RATE_LIMITED",
      );
      applyRateLimitHeaders(res.headers, rate, RATE_LIMIT, true);
      return res;
    }

    const body = await parseJsonBody(req);
    const input = nvrTestSchema.parse(body);

    const saved = input.nvrId
      ? await prisma.nvr.findUnique({ where: { id: input.nvrId } })
      : null;
    if (input.nvrId && !saved) {
      throw new ApiError("NVR tidak ditemukan", 404, "NOT_FOUND");
    }

    const username = input.username || saved?.username || "";
    if (!username) {
      throw new ApiError(
        "Username wajib diisi untuk verifikasi login RTSP",
        400,
        "BAD_REQUEST",
      );
    }

    let password = input.password || "";
    if (!password && saved) {
      try {
        password = decryptSecret(saved.password);
      } catch {
        throw new ApiError(
          "Kredensial NVR tersimpan tidak dapat didekripsi. Periksa konfigurasi CREDENTIAL_ENCRYPTION_KEY.",
          500,
          "INTERNAL_ERROR",
        );
      }
    }
    if (!password) {
      throw new ApiError(
        "Password wajib diisi untuk verifikasi login RTSP (atau gunakan NVR yang sudah tersimpan)",
        400,
        "BAD_REQUEST",
      );
    }

    const host = input.host;
    const port = input.port;
    const brand = input.brand;
    const channel = input.channel;
    const streamType = input.streamType;

    const sampleUrl = buildRtspUrl({
      brand,
      host,
      port,
      username,
      password,
      channel,
      streamType,
    });

    const probe = await probeRtsp({
      host,
      port,
      brand,
      username,
      password,
      channel,
      streamType,
      timeoutMs: RTSP_TIMEOUT_MS,
    });

    await logAccess(req, session, "nvr.test", `${host}:${port} ch${channel}`);

    return ok({
      reachable: probe.reachable,
      authenticated: probe.authenticated,
      statusCode: probe.statusCode,
      statusText: probe.statusText,
      latencyMs: probe.latencyMs,
      channel,
      streamType,
      sampleRtspUrlMasked: redactCredentials(sampleUrl),
      ...(probe.error ? { error: probe.error } : {}),
      message:
        probe.error ??
        `Login RTSP berhasil (${probe.latencyMs ?? 0} ms)${
          probe.tracks.length > 0 ? ` · track: ${probe.tracks.join(", ")}` : ""
        }.`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
