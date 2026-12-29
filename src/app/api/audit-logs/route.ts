import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import type { AccessLogItem } from "@/lib/types";
import { auditQuerySchema } from "@/lib/validation";
import { requireSession } from "@/server/auth/guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ["admin"]);

    const sp = req.nextUrl.searchParams;
    const raw: Record<string, string> = {};
    for (const key of ["page", "pageSize", "action", "userId"] as const) {
      const value = sp.get(key);
      if (value !== null && value.trim() !== "") {
        raw[key] = value.trim();
      }
    }
    const query = auditQuerySchema.parse(raw);

    const where: Prisma.AccessLogWhereInput = {};
    if (query.action) where.action = { contains: query.action };
    if (query.userId) where.userId = query.userId;

    const [logs, total] = await Promise.all([
      prisma.accessLog.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: { user: { select: { id: true, email: true, name: true } } },
      }),
      prisma.accessLog.count({ where }),
    ]);

    const items: AccessLogItem[] = logs.map((log) => ({
      id: log.id,
      userId: log.userId,
      ip: log.ip,
      action: log.action,
      resource: log.resource,
      createdAt: log.createdAt.toISOString(),
      user: log.user
        ? { id: log.user.id, email: log.user.email, name: log.user.name }
        : null,
    }));

    return ok({
      items,
      total,
      page: query.page,
      pageSize: query.pageSize,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
