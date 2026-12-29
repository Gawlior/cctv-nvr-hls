import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/http";

interface AuditActor {
  id: string;
}

/**
 * Catat audit log akses/perubahan. Best-effort: kegagalan menulis audit tidak
 * boleh menggagalkan request utama.
 */
export async function logAccess(
  req: NextRequest,
  session: AuditActor | null,
  action: string,
  resource?: string | null,
): Promise<void> {
  try {
    await prisma.accessLog.create({
      data: {
        userId: session?.id ?? null,
        ip: getClientIp(req),
        action,
        resource: resource ?? null,
      },
    });
  } catch (error) {
    console.warn(
      `[audit] gagal mencatat "${action}":`,
      error instanceof Error ? error.message : "unknown error",
    );
  }
}
