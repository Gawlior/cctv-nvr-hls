import { NextRequest } from "next/server";
import { decryptSecret } from "@/lib/crypto";
import { ApiError, fail, getClientIp, handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { nvrDiscoverSchema } from "@/lib/validation";
import { logAccess } from "@/server/audit/log";
import { requireSession } from "@/server/auth/guard";
import { discoverNvrChannels } from "@/server/nvrs/rtsp-probe";
import { applyRateLimitHeaders, checkRateLimit } from "@/server/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const DISCOVER_TIMEOUT_MS = 3000;
const RATE_LIMIT = 6;
const RATE_WINDOW_MS = 60_000;

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req, ["admin", "operator"]);
    const rate = checkRateLimit(
      `nvr:discover:${session.id}:${getClientIp(req)}`,
      RATE_LIMIT,
      RATE_WINDOW_MS,
    );
    if (!rate.allowed) {
      const res = fail(
        "Terlalu banyak pemindaian. Tunggu sebentar lalu coba lagi.",
        429,
        "RATE_LIMITED",
      );
      applyRateLimitHeaders(res.headers, rate, RATE_LIMIT, true);
      return res;
    }

    const body = await parseJsonBody(req);
    const input = nvrDiscoverSchema.parse(body);

    const saved = input.nvrId
      ? await prisma.nvr.findUnique({ where: { id: input.nvrId } })
      : null;
    if (input.nvrId && !saved) {
      throw new ApiError("NVR tidak ditemukan", 404, "NOT_FOUND");
    }

    const host = input.host ?? saved?.host;
    const port = input.port ?? saved?.port ?? 554;
    const brand = input.brand ?? saved?.brand ?? "generic";
    const username = input.username ?? saved?.username ?? "";
    if (!host) throw new ApiError("Host NVR wajib diisi", 400, "BAD_REQUEST");
    if (!username) {
      throw new ApiError("Username wajib diisi untuk scan RTSP", 400, "BAD_REQUEST");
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
        "Password wajib diisi untuk scan kamera (atau gunakan NVR yang sudah tersimpan)",
        400,
        "BAD_REQUEST",
      );
    }

    const existingChannels = new Set<number>();
    if (saved) {
      const existing = await prisma.camera.findMany({
        where: { nvrId: saved.id },
        select: { channel: true },
      });
      for (const camera of existing) existingChannels.add(camera.channel);
    }

    const result = await discoverNvrChannels({
      host,
      port,
      brand,
      username,
      password,
      maxChannels: input.maxChannels,
      streamType: input.streamType,
      timeoutMs: DISCOVER_TIMEOUT_MS,
    });

    await logAccess(
      req,
      session,
      "nvr.discover",
      `${host}:${port} (${result.found.length} ditemukan dari ${input.maxChannels})`,
    );

    return ok({
      ...result,
      found: result.found.map((camera) => ({
        ...camera,
        alreadyRegistered: existingChannels.has(camera.channel),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
