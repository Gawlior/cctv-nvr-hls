import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { ApiError, handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/guard";
import { wifiUpdateSchema } from "@/server/legacy/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireSession(req, ["admin", "operator"]);
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      throw new ApiError("WiFi tidak ditemukan", 404, "NOT_FOUND");
    }
    const input = wifiUpdateSchema.parse(await parseJsonBody(req));
    const existing = await prisma.wifiSpot.findUnique({ where: { id } });
    if (!existing) {
      throw new ApiError("WiFi tidak ditemukan", 404, "NOT_FOUND");
    }

    const data: Prisma.WifiSpotUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.ssid !== undefined) data.ssid = input.ssid;
    if (input.password !== undefined) data.password = input.password;
    if (input.address !== undefined) data.address = input.address;
    if (input.latitude !== undefined) data.latitude = input.latitude;
    if (input.longitude !== undefined) data.longitude = input.longitude;
    const updated = await prisma.wifiSpot.update({ where: { id }, data });
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireSession(req, ["admin", "operator"]);
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      throw new ApiError("WiFi tidak ditemukan", 404, "NOT_FOUND");
    }
    const existing = await prisma.wifiSpot.findUnique({ where: { id } });
    if (!existing) {
      throw new ApiError("WiFi tidak ditemukan", 404, "NOT_FOUND");
    }
    await prisma.wifiSpot.delete({ where: { id } });
    return ok({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
