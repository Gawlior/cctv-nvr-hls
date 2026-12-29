import { NextRequest } from "next/server";
import { ApiError, handleApiError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { safePathsSnapshot, toCameraPublicDetail } from "@/server/cameras/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const camera = await prisma.camera.findFirst({
      where: { id: params.id, isPublic: true, isActive: true },
    });
    if (!camera) {
      throw new ApiError("Kamera tidak ditemukan", 404, "NOT_FOUND");
    }

    const snapshot = await safePathsSnapshot();
    return ok(toCameraPublicDetail(camera, snapshot));
  } catch (error) {
    return handleApiError(error);
  }
}
