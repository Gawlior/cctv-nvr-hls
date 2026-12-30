import { NextRequest } from "next/server";
import { handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/guard";
import { settingsUpdateSchema } from "@/server/legacy/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function readSettings() {
  const rows = await prisma.siteSetting.findMany({
    where: { key: { in: ["nm", "running_text"] } },
  });
  const map = new Map(rows.map((row) => [row.key, row.value]));
  return {
    nm: map.get("nm") ?? "",
    running_text: map.get("running_text") ?? "",
  };
}

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);
    return ok(await readSettings());
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);
    const input = settingsUpdateSchema.parse(await parseJsonBody(req));
    const updates: Promise<unknown>[] = [];
    if (input.nm !== undefined) {
      updates.push(
        prisma.siteSetting.upsert({
          where: { key: "nm" },
          create: { key: "nm", value: input.nm },
          update: { value: input.nm },
        }),
      );
    }
    if (input.running_text !== undefined) {
      updates.push(
        prisma.siteSetting.upsert({
          where: { key: "running_text" },
          create: { key: "running_text", value: input.running_text },
          update: { value: input.running_text },
        }),
      );
    }
    await Promise.all(updates);
    return ok(await readSettings());
  } catch (error) {
    return handleApiError(error);
  }
}
