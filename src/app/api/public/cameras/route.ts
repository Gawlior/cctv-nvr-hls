import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { fail, getClientIp, handleApiError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import type { CameraPublic, Paginated } from "@/lib/types";
import { publicCameraQuerySchema } from "@/lib/validation";
import { safePathsSnapshot, toCameraPublic } from "@/server/cameras/service";
import { applyRateLimitHeaders, checkRateLimit } from "@/server/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PUBLIC_LIST_RATE_LIMIT = 120;
const PUBLIC_LIST_RATE_WINDOW_MS = 60_000;

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(
      `public:cameras:list:${ip}`,
      PUBLIC_LIST_RATE_LIMIT,
      PUBLIC_LIST_RATE_WINDOW_MS,
    );
    if (!rate.allowed) {
      const res = fail(
        "Terlalu banyak permintaan. Silakan coba lagi beberapa saat lagi.",
        429,
        "RATE_LIMITED",
      );
      applyRateLimitHeaders(res.headers, rate, PUBLIC_LIST_RATE_LIMIT, true);
      return res;
    }

    const sp = req.nextUrl.searchParams;
    const raw: Record<string, string> = {};
    for (const key of ["category", "q", "status", "page", "pageSize"] as const) {
      const value = sp.get(key);
      if (value !== null && value.trim() !== "") {
        raw[key] = value.trim();
      }
    }
    const query = publicCameraQuerySchema.parse(raw);

    const where: Prisma.CameraWhereInput = { isPublic: true, isActive: true };
    if (query.category) where.category = query.category;
    if (query.q) {
      where.OR = [
        { name: { contains: query.q } },
        { description: { contains: query.q } },
        { category: { contains: query.q } },
      ];
    }

    const cameras = await prisma.camera.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });

    const snapshot = await safePathsSnapshot();
    let items = cameras.map((camera) => toCameraPublic(camera, snapshot));

    // Status berasal dari snapshot MediaMTX (in-memory), jadi filter + paginasi
    // dilakukan setelah status dihitung.
    if (query.status !== "all") {
      const wantedStatus = query.status;
      items = items.filter((item) => item.status === wantedStatus);
    }

    const total = items.length;
    const start = (query.page - 1) * query.pageSize;
    const pageItems = items.slice(start, start + query.pageSize);

    const payload: Paginated<CameraPublic> = {
      items: pageItems,
      total,
      page: query.page,
      pageSize: query.pageSize,
    };

    const res = ok(payload);
    applyRateLimitHeaders(res.headers, rate, PUBLIC_LIST_RATE_LIMIT);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
