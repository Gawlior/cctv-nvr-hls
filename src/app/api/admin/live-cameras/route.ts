import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/guard";
import { ensureStatusWorker, getStatusSnapshot } from "@/server/status/camera-status";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);

    ensureStatusWorker();
    const snapshot = getStatusSnapshot();

    const cameras = await prisma.camera.findMany({
      where: { isActive: true, isPublic: true, slug: { not: null } },
      select: { id: true, slug: true, name: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });

    const items = cameras.flatMap((camera) => {
      const slug = camera.slug?.trim();
      if (!slug) return [];
      return [
        {
          id: camera.id,
          slug,
          name: camera.name,
          status: snapshot.items[slug] ?? snapshot.items[camera.id] ?? "unknown",
          hlsUrl: `/api/public/stream/${slug}/hls`,
        },
      ];
    });

    return ok({ items, ts: snapshot.ts, stale: snapshot.stale });
  } catch (error) {
    return handleApiError(error);
  }
}
