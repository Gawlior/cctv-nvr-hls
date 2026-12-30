import { NextRequest } from "next/server";
import { handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/guard";
import { wifiInputSchema } from "@/server/legacy/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);
    const items = await prisma.wifiSpot.findMany({ orderBy: { id: "asc" } });
    return ok(items);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);
    const input = wifiInputSchema.parse(await parseJsonBody(req));
    const max = await prisma.wifiSpot.aggregate({ _max: { id: true } });
    const id = (max._max.id ?? 0) + 1;
    const created = await prisma.wifiSpot.create({ data: { id, ...input } });
    return ok(created);
  } catch (error) {
    return handleApiError(error);
  }
}
