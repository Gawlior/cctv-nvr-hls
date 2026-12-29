import type { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/http";
import { mediaMtxPath } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import type { CameraStatus, StreamHealthItem } from "@/lib/types";
import { requireSession } from "@/server/auth/guard";
import { getPathsSnapshot } from "@/server/stream/mediamtx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);

    const cameras = await prisma.camera.findMany({
      select: { id: true, name: true, isActive: true, isPublic: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });

    const snapshot = await getPathsSnapshot();

    const items: StreamHealthItem[] = cameras.map((camera) => {
      const cameraPath = mediaMtxPath(camera.id);
      const live = snapshot.get(cameraPath);
      let status: CameraStatus = "unknown";
      if (snapshot.size > 0) {
        if (!live) status = "offline";
        else status = live.ready ? "online" : "unknown";
      }

      return {
        cameraId: camera.id,
        name: camera.name,
        isActive: camera.isActive,
        isPublic: camera.isPublic,
        path: cameraPath,
        status,
        ready: live?.ready ?? false,
        readers: live?.readers ?? 0,
        tracks: live?.tracks ?? [],
        bytesReceived: live?.bytesReceived ?? 0,
      };
    });

    return ok(items);
  } catch (error) {
    return handleApiError(error);
  }
}
