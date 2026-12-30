import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { handleApiError, ok, parseJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/guard";
import { profileUpdateSchema } from "@/server/legacy/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);
    const profile = await prisma.legacyProfile.findFirst({ orderBy: { id: "asc" } });
    return ok(
      profile ?? {
        id: 1,
        name: "",
        address: "",
        phone: "",
        email: "",
        logo: "",
        description: "",
        timeZone: "",
      },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest) {
  try {
    await requireSession(req, ["admin", "operator"]);
    const input = profileUpdateSchema.parse(await parseJsonBody(req));
    const existing = await prisma.legacyProfile.findFirst({ orderBy: { id: "asc" } });
    const data: Prisma.LegacyProfileUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.address !== undefined) data.address = input.address;
    if (input.phone !== undefined) data.phone = input.phone;
    if (input.email !== undefined) data.email = input.email;
    if (input.logo !== undefined) data.logo = input.logo;
    if (input.description !== undefined) data.description = input.description;
    if (input.timeZone !== undefined) data.timeZone = input.timeZone;

    const saved = existing
      ? await prisma.legacyProfile.update({ where: { id: existing.id }, data })
      : await prisma.legacyProfile.create({
          data: {
            id: 1,
            name: input.name ?? "",
            address: input.address ?? "",
            phone: input.phone ?? "",
            email: input.email ?? "",
            logo: input.logo ?? "",
            description: input.description ?? "",
            timeZone: input.timeZone ?? "",
          },
        });
    return ok(saved);
  } catch (error) {
    return handleApiError(error);
  }
}
