import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);
    const items = await prisma.legacyCctv.findMany({ orderBy: { id: "asc" } });
    return ok(items);
  } catch (error) {
    return handleApiError(error);
  }
}
