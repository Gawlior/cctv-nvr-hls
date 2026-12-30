import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { ApiError, handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/guard";
import { groupUpdateSchema } from "@/server/legacy/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireSession(req, ["admin", "operator"]);
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      throw new ApiError("Grup tidak ditemukan", 404, "NOT_FOUND");
    }
    const input = groupUpdateSchema.parse(await parseJsonBody(req));
    const existing = await prisma.legacyGroup.findUnique({ where: { id } });
    if (!existing) {
      throw new ApiError("Grup tidak ditemukan", 404, "NOT_FOUND");
    }

    const data: Prisma.LegacyGroupUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.cabangId !== undefined) data.cabangId = input.cabangId;
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
    const updated = await prisma.legacyGroup.update({ where: { id }, data });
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
      throw new ApiError("Grup tidak ditemukan", 404, "NOT_FOUND");
    }
    const existing = await prisma.legacyGroup.findUnique({ where: { id } });
    if (!existing) {
      throw new ApiError("Grup tidak ditemukan", 404, "NOT_FOUND");
    }
    const used = await prisma.legacyCctv.count({ where: { groupId: id } });
    if (used > 0) {
      throw new ApiError("Grup masih digunakan oleh CCTV", 409, "CONFLICT");
    }
    await prisma.legacyGroup.delete({ where: { id } });
    return ok({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
