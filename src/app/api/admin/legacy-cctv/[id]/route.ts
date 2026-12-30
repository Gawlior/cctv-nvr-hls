import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { ApiError, handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/guard";
import { legacyCctvUpdateSchema } from "@/server/legacy/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireSession(req, ["admin", "operator"]);
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      throw new ApiError("CCTV tidak ditemukan", 404, "NOT_FOUND");
    }
    const input = legacyCctvUpdateSchema.parse(await parseJsonBody(req));

    const existing = await prisma.legacyCctv.findUnique({ where: { id } });
    if (!existing) {
      throw new ApiError("CCTV tidak ditemukan", 404, "NOT_FOUND");
    }

    const data: Prisma.LegacyCctvUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.groupId !== undefined) {
      const group = await prisma.legacyGroup.findUnique({ where: { id: input.groupId } });
      if (!group) {
        throw new ApiError("Grup tidak ditemukan", 404, "NOT_FOUND");
      }
      data.groupId = input.groupId;
      data.groupName = group.name;
    } else if (input.groupName !== undefined) {
      data.groupName = input.groupName;
    }
    if (input.address !== undefined) data.address = input.address;
    if (input.latitude !== undefined) data.latitude = input.latitude;
    if (input.longitude !== undefined) data.longitude = input.longitude;
    if (input.isActive !== undefined) data.isActive = input.isActive;
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;

    const updated = await prisma.legacyCctv.update({ where: { id }, data });
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
