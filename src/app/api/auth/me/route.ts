import { NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { fail, handleApiError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { toSessionUser } from "@/server/auth/guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await getSession(req);
    if (!session) {
      return fail("Silakan login terlebih dahulu", 401, "UNAUTHORIZED");
    }

    // Ambil ulang dari DB agar data user (nama/role/email) selalu terbaru.
    const user = await prisma.user.findUnique({
      where: { id: session.id },
      select: { id: true, email: true, name: true, role: true },
    });

    if (!user) {
      return fail("Sesi tidak valid: user tidak ditemukan", 401, "UNAUTHORIZED");
    }

    return ok(toSessionUser(user));
  } catch (error) {
    return handleApiError(error);
  }
}
