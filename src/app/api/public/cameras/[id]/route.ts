import { NextRequest } from "next/server";
import { ApiError, handleApiError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { safePathsSnapshot, toCameraPublicDetail } from "@/server/cameras/service";
import { findPublicCameraByIdOrSlug } from "@/server/stream/camera";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const found = await findPublicCameraByIdOrSlug(params.id);
    if (!found) {
      throw new ApiError("Kamera tidak ditemukan", 404, "NOT_FOUND");
    }
    const camera = await prisma.camera.findUnique({ where: { id: found.id } });
    if (!camera) {
      throw new ApiError("Kamera tidak ditemukan", 404, "NOT_FOUND");
    }

    const snapshot = await safePathsSnapshot();
    return ok(toCameraPublicDetail(camera, snapshot));
  } catch (error) {
    return handleApiError(error);
  }
}
