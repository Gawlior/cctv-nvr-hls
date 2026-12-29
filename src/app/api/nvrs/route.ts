import { NextRequest } from "next/server";
import { encryptSecret } from "@/lib/crypto";
import { ApiError, created, handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { nvrInputSchema } from "@/lib/validation";
import { logAccess } from "@/server/audit/log";
import { requireSession } from "@/server/auth/guard";
import { toNvrAdmin } from "@/server/nvrs/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);

    const nvrs = await prisma.nvr.findMany({
      include: { _count: { select: { cameras: true } } },
      orderBy: { name: "asc" },
    });

    return ok(nvrs.map((nvr) => toNvrAdmin(nvr, nvr._count.cameras)));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req, ["admin", "operator"]);
    const body = await parseJsonBody(req);
    const input = nvrInputSchema.parse(body);

    if (!input.password) {
      throw new ApiError("Password wajib diisi", 422, "VALIDATION_ERROR", {
        fieldErrors: { password: ["Password wajib diisi"] },
      });
    }

    const nvr = await prisma.nvr.create({
      data: {
        name: input.name,
        host: input.host,
        port: input.port,
        username: input.username,
        password: encryptSecret(input.password),
        brand: input.brand,
      },
    });

    await logAccess(req, session, "nvr.create", nvr.id);

    return created(toNvrAdmin(nvr, 0));
  } catch (error) {
    return handleApiError(error);
  }
}
