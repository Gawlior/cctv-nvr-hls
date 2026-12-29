import { NextRequest } from "next/server";
import { hashPassword } from "@/lib/auth";
import { ApiError, created, handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { userCreateSchema } from "@/lib/validation";
import { logAccess } from "@/server/audit/log";
import { requireSession } from "@/server/auth/guard";
import {
  isPrismaErrorCode,
  normalizeEmail,
  toUserAdmin,
} from "@/server/users/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ["admin"]);

    const users = await prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { accessLogs: true } },
      },
    });

    return ok(users.map(toUserAdmin));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req, ["admin"]);
    const body = await parseJsonBody(req);
    const input = userCreateSchema.parse(body);
    const email = normalizeEmail(input.email);

    const duplicate = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (duplicate) {
      throw new ApiError("Email sudah terdaftar", 409, "CONFLICT");
    }

    const passwordHash = await hashPassword(input.password);

    let user;
    try {
      user = await prisma.user.create({
        data: {
          email,
          name: input.name ?? null,
          password: passwordHash,
          role: input.role,
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { accessLogs: true } },
        },
      });
    } catch (error) {
      if (isPrismaErrorCode(error, "P2002")) {
        throw new ApiError("Email sudah terdaftar", 409, "CONFLICT");
      }
      throw error;
    }

    await logAccess(req, session, "user.create", user.id);

    return created(toUserAdmin(user));
  } catch (error) {
    return handleApiError(error);
  }
}
