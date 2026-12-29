import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { ApiError, handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { cameraUpdateSchema } from "@/lib/validation";
import { logAccess } from "@/server/audit/log";
import { requireSession } from "@/server/auth/guard";
import {
  buildRtspFromNvr,
  isPrismaErrorCode,
  normalizeStreamType,
  removeCameraPathBestEffort,
  safePathsSnapshot,
  syncCameraPathBestEffort,
  toCameraAdmin,
} from "@/server/cameras/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireSession(req, ["admin", "operator"]);

    const camera = await prisma.camera.findUnique({
      where: { id: params.id },
      include: { nvr: { select: { name: true } } },
    });
    if (!camera) {
      throw new ApiError("Kamera tidak ditemukan", 404, "NOT_FOUND");
    }

    const snapshot = await safePathsSnapshot();
    return ok(toCameraAdmin(camera, snapshot));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession(req, ["admin", "operator"]);
    const body = await parseJsonBody(req);
    const input = cameraUpdateSchema.parse(body);

    const existing = await prisma.camera.findUnique({
      where: { id: params.id },
      include: { nvr: true },
    });
    if (!existing) {
      throw new ApiError("Kamera tidak ditemukan", 404, "NOT_FOUND");
    }

    const nextNvrId = input.nvrId ?? existing.nvrId;
    const nextChannel = input.channel ?? existing.channel;
    const existingStreamType = normalizeStreamType(existing.streamType);
    const nextStreamType =
      input.streamType !== undefined
        ? normalizeStreamType(input.streamType)
        : existingStreamType;
    const nextIsActive = input.isActive ?? existing.isActive;

    let nvr = existing.nvr;
    if (nextNvrId !== existing.nvrId) {
      const found = await prisma.nvr.findUnique({ where: { id: nextNvrId } });
      if (!found) {
        throw new ApiError("NVR tidak ditemukan", 404, "NOT_FOUND");
      }
      nvr = found;
    }

    const overrideRtsp = typeof input.rtspUrl === "string" ? input.rtspUrl.trim() : "";
    const rtspNeedsRebuild =
      nextNvrId !== existing.nvrId ||
      nextChannel !== existing.channel ||
      nextStreamType !== existingStreamType;

    let plaintextRtsp: string | null = null;
    let encryptedRtsp: string | undefined;

    if (overrideRtsp) {
      // Override manual: trim lalu enkripsi langsung.
      plaintextRtsp = overrideRtsp;
      encryptedRtsp = encryptSecret(overrideRtsp);
    } else if (rtspNeedsRebuild) {
      // NVR/channel/streamType berubah: bangun ulang dari kredensial NVR.
      plaintextRtsp = buildRtspFromNvr(nvr, nextChannel, nextStreamType);
      encryptedRtsp = encryptSecret(plaintextRtsp);
    }

    if (input.slug !== undefined && input.slug !== null && input.slug !== existing.slug) {
      const taken = await prisma.camera.findUnique({
        where: { slug: input.slug },
        select: { id: true },
      });
      if (taken && taken.id !== existing.id) {
        throw new ApiError("Slug URL sudah digunakan kamera lain", 409, "CONFLICT");
      }
    }

    const data: Prisma.CameraUncheckedUpdateInput = {};
    if (input.slug !== undefined) data.slug = input.slug;
    if (input.name !== undefined) data.name = input.name;
    if (input.description !== undefined) data.description = input.description;
    if (input.nvrId !== undefined) data.nvrId = input.nvrId;
    if (input.channel !== undefined) data.channel = input.channel;
    if (input.streamType !== undefined) data.streamType = nextStreamType;
    if (input.latitude !== undefined) data.latitude = input.latitude;
    if (input.longitude !== undefined) data.longitude = input.longitude;
    if (input.category !== undefined) data.category = input.category;
    if (input.isPublic !== undefined) data.isPublic = input.isPublic;
    if (input.isActive !== undefined) data.isActive = input.isActive;
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
    if (encryptedRtsp !== undefined) data.rtspUrl = encryptedRtsp;

    let updated;
    try {
      updated = await prisma.camera.update({
        where: { id: existing.id },
        data,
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

    // Untuk sinkronisasi MediaMTX, butuh RTSP plaintext. Jika tidak dihitung ulang
    // di atas, dekripsi nilai yang tersimpan.
    if (plaintextRtsp === null) {
      try {
        plaintextRtsp = decryptSecret(updated.rtspUrl);
      } catch {
        console.warn(
          `[camera] gagal mendekripsi rtsp kamera ${updated.id} untuk sinkronisasi MediaMTX`,
        );
      }
    }

    if (nextIsActive) {
      if (plaintextRtsp) {
        await syncCameraPathBestEffort(updated.id, plaintextRtsp);
      }
    } else {
      await removeCameraPathBestEffort(updated.id);
    }

    await logAccess(req, session, "camera.update", updated.id);

    const snapshot = await safePathsSnapshot();
    return ok(toCameraAdmin(updated, snapshot));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession(req, ["admin", "operator"]);

    const existing = await prisma.camera.findUnique({
      where: { id: params.id },
      select: { id: true },
    });
    if (!existing) {
      throw new ApiError("Kamera tidak ditemukan", 404, "NOT_FOUND");
    }

    await prisma.camera.delete({ where: { id: existing.id } });
    await removeCameraPathBestEffort(existing.id);
    await logAccess(req, session, "camera.delete", existing.id);

    return ok({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
