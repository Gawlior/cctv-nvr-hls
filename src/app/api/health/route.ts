import { ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Health check publik. Sengaja selalu mengembalikan HTTP 200 dengan
 * `status: "degraded"` saat DB bermasalah, agar uptime monitor / reverse proxy
 * tetap bisa membaca payload status (tidak dianggap hard failure).
 */
export async function GET() {
  let dbOk = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch (error) {
    console.warn(
      "[health] pemeriksaan database gagal:",
      error instanceof Error ? error.name : "unknown error",
    );
  }

  return ok({
    status: dbOk ? "ok" : "degraded",
    db: dbOk ? "ok" : "error",
    timestamp: new Date().toISOString(),
  });
}
