import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { encryptSecret } from "@/lib/crypto";
import { ApiError, created, handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { cameraInputSchema } from "@/lib/validation";
import { logAccess } from "@/server/audit/log";
import { requireSession } from "@/server/auth/guard";
import {
  buildRtspFromNvr,
  isPrismaErrorCode,
  normalizeStreamType,
  safePathsSnapshot,
  syncCameraPathBestEffort,
  toCameraAdmin,
} from "@/server/cameras/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function parseBooleanFilter(value: string | null): boolean | undefined {
  if (value === null) return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === "true" || normalized === "1") return true;
  if (normalized === "false" || normalized === "0") return false;
  return undefined;
}

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);

    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim();
    const nvrId = sp.get("nvrId")?.trim();
    const category = sp.get("category")?.trim();
    const isPublic = parseBooleanFilter(sp.get("isPublic"));
    const isActive = parseBooleanFilter(sp.get("isActive"));

    const where: Prisma.CameraWhereInput = {};
    if (q) {
      where.OR = [
        { name: { contains: q } },
        { slug: { contains: q } },
        { description: { contains: q } },
        { category: { contains: q } },
      ];
    }
    if (nvrId) where.nvrId = nvrId;
    if (category) where.category = category;
    if (isPublic !== undefined) where.isPublic = isPublic;
    if (isActive !== undefined) where.isActive = isActive;

    const cameras = await prisma.camera.findMany({
      where,
      include: { nvr: { select: { name: true } } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });

    const snapshot = await safePathsSnapshot();
    return ok(cameras.map((camera) => toCameraAdmin(camera, snapshot)));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req, ["admin", "operator"]);
    const body = await parseJsonBody(req);
    const input = cameraInputSchema.parse(body);

    const nvr = await prisma.nvr.findUnique({ where: { id: input.nvrId } });
    if (!nvr) {
      throw new ApiError("NVR tidak ditemukan", 404, "NOT_FOUND");
    }

    const slug = input.slug ?? null;
    if (slug) {
      const taken = await prisma.camera.findUnique({ where: { slug }, select: { id: true } });
      if (taken) {
        throw new ApiError("Slug URL sudah digunakan kamera lain", 409, "CONFLICT");
      }
    }

    const streamType = normalizeStreamType(input.streamType);
    const overrideRtsp = typeof input.rtspUrl === "string" ? input.rtspUrl.trim() : "";
    // Jika override diisi, pakai apa adanya; selain itu bangun dari kredensial NVR.
    const plaintextRtsp = overrideRtsp || buildRtspFromNvr(nvr, input.channel, streamType);
    const encryptedRtsp = encryptSecret(plaintextRtsp);

    let camera;
    try {
      camera = await prisma.camera.create({
        data: {
          slug,
          name: input.name,
          description: input.description ?? null,
          nvrId: input.nvrId,
          channel: input.channel,
          streamType,
          rtspUrl: encryptedRtsp,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          category: input.category ?? null,
          isPublic: input.isPublic,
          isActive: input.isActive,
          sortOrder: input.sortOrder,
        },
        include: { nvr: { select: { name: true } } },
      });
    } catch (error) {
      if (isPrismaErrorCode(error, "P2002")) {
        const target = String((error as { meta?: { target?: unknown } }).meta?.target ?? "");
        throw new ApiError(
          target.includes("slug")
            ? "Slug URL sudah digunakan kamera lain"
            : "Kombinasi NVR dan channel sudah digunakan kamera lain",
          409,
          "CONFLICT",
        );
      }
      throw error;
    }

    if (camera.isActive) {
      await syncCameraPathBestEffort(camera.id, plaintextRtsp);
    }

    await logAccess(req, session, "camera.create", camera.id);

    const snapshot = await safePathsSnapshot();
    return created(toCameraAdmin(camera, snapshot));
  } catch (error) {
    return handleApiError(error);
  }
}
