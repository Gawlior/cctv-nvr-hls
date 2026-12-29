import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { hashPassword } from "@/lib/auth";
import { ApiError, handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { userUpdateSchema } from "@/lib/validation";
import { logAccess } from "@/server/audit/log";
import { requireSession } from "@/server/auth/guard";
import {
  isPrismaErrorCode,
  normalizeEmail,
  stripEmptyPassword,
  toUserAdmin,
} from "@/server/users/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { accessLogs: true } },
} satisfies Prisma.UserSelect;

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession(req, ["admin"]);
    const body = stripEmptyPassword(await parseJsonBody(req));
    const input = userUpdateSchema.parse(body);

    const existing = await prisma.user.findUnique({
      where: { id: params.id },
      select: { id: true, role: true },
    });
    if (!existing) {
      throw new ApiError("User tidak ditemukan", 404, "NOT_FOUND");
    }

    if (input.role !== undefined && input.role !== "admin" && existing.role === "admin") {
      const adminCount = await prisma.user.count({ where: { role: "admin" } });
      if (adminCount <= 1) {
        throw new ApiError("Admin terakhir tidak dapat diturunkan menjadi operator", 400, "LAST_ADMIN");
      }
    }

    const data: Prisma.UserUpdateInput = {};

    if (input.email !== undefined) {
      const email = normalizeEmail(input.email);
      const duplicate = await prisma.user.findFirst({
        where: { email, NOT: { id: existing.id } },
        select: { id: true },
      });
      if (duplicate) {
        throw new ApiError("Email sudah terdaftar", 409, "CONFLICT");
      }
      data.email = email;
    }
    if (input.name !== undefined) data.name = input.name;
    if (input.role !== undefined) data.role = input.role;
    // Password hanya di-hash ulang bila diisi.
    if (input.password) data.password = await hashPassword(input.password);

    let updated;
    try {
      updated = await prisma.user.update({
        where: { id: existing.id },
        data,
        select: USER_SELECT,
      });
    } catch (error) {
      if (isPrismaErrorCode(error, "P2002")) {
        throw new ApiError("Email sudah terdaftar", 409, "CONFLICT");
      }
      throw error;
    }

    await logAccess(req, session, "user.update", updated.id);

    return ok(toUserAdmin(updated));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession(req, ["admin"]);
    const targetId = params.id;

    if (session.id === targetId) {
      throw new ApiError("Tidak dapat menghapus akun sendiri", 400, "CANNOT_DELETE_SELF");
    }

    const target = await prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, role: true },
    });
    if (!target) {
      throw new ApiError("User tidak ditemukan", 404, "NOT_FOUND");
    }

    if (target.role === "admin") {
      const adminCount = await prisma.user.count({ where: { role: "admin" } });
      if (adminCount <= 1) {
        throw new ApiError("Admin terakhir tidak dapat dihapus", 400, "LAST_ADMIN");
      }
    }

    await prisma.user.delete({ where: { id: target.id } });
    await logAccess(req, session, "user.delete", target.id);

    return ok({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
