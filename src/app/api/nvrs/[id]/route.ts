import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { encryptSecret } from "@/lib/crypto";
import { ApiError, handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { nvrUpdateSchema } from "@/lib/validation";
import { logAccess } from "@/server/audit/log";
import { requireSession } from "@/server/auth/guard";
import {
  rebuildNvrCamerasRtspBestEffort,
  removeCameraPathBestEffort,
} from "@/server/cameras/service";
import {
  isNvrConnectionChanged,
  stripEmptyPassword,
  toNvrAdmin,
} from "@/server/nvrs/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireSession(req, ["admin", "operator"]);

    const nvr = await prisma.nvr.findUnique({
      where: { id: params.id },
      include: { _count: { select: { cameras: true } } },
    });
    if (!nvr) {
      throw new ApiError("NVR tidak ditemukan", 404, "NOT_FOUND");
    }

    return ok(toNvrAdmin(nvr, nvr._count.cameras));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession(req, ["admin", "operator"]);
    const body = stripEmptyPassword(await parseJsonBody(req));
    const input = nvrUpdateSchema.parse(body);

    const existing = await prisma.nvr.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        host: true,
        port: true,
        username: true,
        brand: true,
        cameras: {
          select: {
            id: true,
            channel: true,
            streamType: true,
            isActive: true,
            rtspUrl: true,
          },
        },
      },
    });
    if (!existing) {
      throw new ApiError("NVR tidak ditemukan", 404, "NOT_FOUND");
    }

    const connectionChanged = isNvrConnectionChanged(existing, input);

    const data: Prisma.NvrUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.host !== undefined) data.host = input.host;
    if (input.port !== undefined) data.port = input.port;
    if (input.username !== undefined) data.username = input.username;
    if (input.brand !== undefined) data.brand = input.brand;
    // Password kosong / tidak dikirim = tidak diubah.
    if (input.password) data.password = encryptSecret(input.password);

    const updated = await prisma.nvr.update({
      where: { id: existing.id },
      data,
      include: { _count: { select: { cameras: true } } },
    });

    // Field koneksi berubah: rebuild RTSP semua kamera NVR + resync MediaMTX
    // (best-effort per kamera, tidak pernah menggagalkan response).
    if (connectionChanged && existing.cameras.length > 0) {
      await rebuildNvrCamerasRtspBestEffort(updated, existing.cameras);
    }

    await logAccess(req, session, "nvr.update", updated.id);

    return ok(toNvrAdmin(updated, updated._count.cameras));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession(req, ["admin", "operator"]);

    const existing = await prisma.nvr.findUnique({
      where: { id: params.id },
      select: { id: true, cameras: { select: { id: true } } },
    });
    if (!existing) {
      throw new ApiError("NVR tidak ditemukan", 404, "NOT_FOUND");
    }

    // Hapus path MediaMTX semua kamera NVR terlebih dahulu (best-effort).
    // Path kamera akan invalid setelah row kamera terhapus oleh cascade.
    for (const camera of existing.cameras) {
      await removeCameraPathBestEffort(camera.id);
    }

    await prisma.nvr.delete({ where: { id: existing.id } });
    await logAccess(req, session, "nvr.delete", existing.id);

    return ok({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
