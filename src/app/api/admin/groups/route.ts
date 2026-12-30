import { NextRequest } from "next/server";
import { handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/guard";
import { groupInputSchema } from "@/server/legacy/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);
    const items = await prisma.legacyGroup.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
    return ok(items);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);
    const input = groupInputSchema.parse(await parseJsonBody(req));
    const max = await prisma.legacyGroup.aggregate({ _max: { id: true } });
    const id = (max._max.id ?? 0) + 1;
    const created = await prisma.legacyGroup.create({
      data: { id, cabangId: input.cabangId, name: input.name, sortOrder: input.sortOrder },
    });
    return ok(created);
  } catch (error) {
    return handleApiError(error);
  }
}
