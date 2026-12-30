import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);

    const [totalCctv, activeCctv, groups, wifiActive, visitRows] = await Promise.all([
      prisma.legacyCctv.count(),
      prisma.legacyCctv.count({ where: { isActive: true } }),
      prisma.legacyGroup.count(),
      prisma.wifiSpot.count(),
      prisma.visitStat.findMany({
        where: { key: { in: ["visits_today", "visits_30d", "visits_total"] } },
      }),
    ]);

    const visits = new Map(visitRows.map((row) => [row.key, row.value]));
    return ok({
      totalCctv,
      activeCctv,
      inactiveCctv: totalCctv - activeCctv,
      groups,
      wifiActive,
      visitsToday: visits.get("visits_today") ?? 0,
      visits30d: visits.get("visits_30d") ?? 0,
      visitsTotal: visits.get("visits_total") ?? 0,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
