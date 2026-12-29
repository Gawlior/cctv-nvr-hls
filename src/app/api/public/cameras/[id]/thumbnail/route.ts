import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { fail, getClientIp, handleApiError } from "@/lib/http";
import { applyRateLimitHeaders, checkRateLimit } from "@/server/rate-limit";
import { findPublicActiveCamera } from "@/server/stream/camera";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SAFE_CAMERA_ID = /^[A-Za-z0-9_-]+$/;
const NOT_FOUND_CODE = "NOT_FOUND";
const THUMBNAIL_RATE_LIMIT = 1200; // per menit per IP
const THUMBNAIL_RATE_WINDOW_MS = 60_000;

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(
      `public:thumbnail:${ip}`,
      THUMBNAIL_RATE_LIMIT,
      THUMBNAIL_RATE_WINDOW_MS,
    );
    if (!rate.allowed) {
      const res = fail("Terlalu banyak permintaan thumbnail", 429, "RATE_LIMITED");
      applyRateLimitHeaders(res.headers, rate, THUMBNAIL_RATE_LIMIT, true);
      return res;
    }

    const id = params.id;
    if (!id || !SAFE_CAMERA_ID.test(id)) {
      return fail("Kamera tidak ditemukan", 404, NOT_FOUND_CODE);
    }

    const camera = await findPublicActiveCamera(id);
    if (!camera) {
      return fail("Kamera tidak ditemukan", 404, NOT_FOUND_CODE);
    }

    const snapshotDir = path.resolve(process.env.SNAPSHOT_DIR || "./snapshots");
    const filePath = path.join(snapshotDir, `${camera.id}.jpg`);
    if (path.dirname(filePath) !== snapshotDir) {
      return fail("Thumbnail belum tersedia", 404, NOT_FOUND_CODE);
    }

    let data: Buffer;
    try {
      data = await readFile(filePath);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | null)?.code;
      if (code === "ENOENT" || code === "ENOTDIR" || code === "EISDIR") {
        return fail("Thumbnail belum tersedia", 404, NOT_FOUND_CODE);
      }
      throw err;
    }

    const body = new Uint8Array(data.byteLength);
    body.set(data);

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=30, stale-while-revalidate=30",
        "Content-Length": String(body.byteLength),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
