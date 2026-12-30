import { NextResponse, type NextRequest } from "next/server";
import { fail, getClientIp, handleApiError } from "@/lib/http";
import { MEDIAMTX_INTERNAL, mediaMtxPath } from "@/lib/media";
import { applyRateLimitHeaders, checkRateLimit } from "@/server/rate-limit";
import { findPublicCameraByIdOrSlug } from "@/server/stream/camera";
import {
  buildHlsUpstreamPath,
  isValidHlsSegments,
  rewritePlaylist,
  safeHlsQuery,
} from "@/server/stream/hls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HLS_TIMEOUT_MS = 15_000;
const PLAYLIST_CONTENT_TYPE = "application/vnd.apple.mpegurl";
const SEGMENT_CACHE_CONTROL = "public, max-age=30";
const HLS_RATE_LIMIT = 12_000; // per menit per IP (cukup untuk banyak penonton di NAT)
const HLS_RATE_WINDOW_MS = 60_000;

function hlsBase(): string {
  return MEDIAMTX_INTERNAL.hls().replace(/\/+$/, "");
}

function isPlaylistPath(path: string): boolean {
  return path.toLowerCase().endsWith(".m3u8");
}

function isPlaylistContentType(value: string | null): boolean {
  return (value || "").toLowerCase().includes("mpegurl");
}

function upstreamErrorName(err: unknown): string {
  return err instanceof Error ? err.name : "error";
}

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string; path?: string[] } },
) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`stream:hls:${ip}`, HLS_RATE_LIMIT, HLS_RATE_WINDOW_MS);
    if (!rate.allowed) {
      const res = fail("Terlalu banyak permintaan stream", 429, "RATE_LIMITED");
      applyRateLimitHeaders(res.headers, rate, HLS_RATE_LIMIT, true);
      return res;
    }

    const camera = await findPublicCameraByIdOrSlug(params.id);
    if (!camera) return fail("Kamera tidak ditemukan", 404, "NOT_FOUND");

    const segments = params.path ?? [];
    if (!isValidHlsSegments(segments)) {
      return fail("Path stream tidak valid", 400, "BAD_REQUEST");
    }

    const cameraPath = mediaMtxPath(camera.id);
    const relativePath = buildHlsUpstreamPath(segments);
    // Teruskan hanya parameter HLS yang dibutuhkan MediaMTX: `session` + query
    // LL-HLS (`_HLS_msn`, `_HLS_part`, `_HLS_skip`); query lain dibuang.
    const upstreamUrl = `${hlsBase()}/${encodeURIComponent(cameraPath)}/${relativePath}${safeHlsQuery(
      req.nextUrl.searchParams,
    )}`;

    const upstreamHeaders = new Headers({ Accept: "*/*" });
    const range = req.headers.get("range");
    if (range && range.length <= 128 && !isPlaylistPath(relativePath)) {
      upstreamHeaders.set("Range", range);
    }

    let upstream: Response;
    try {
      upstream = await fetch(upstreamUrl, {
        method: "GET",
        headers: upstreamHeaders,
        cache: "no-store",
        signal: AbortSignal.timeout(HLS_TIMEOUT_MS),
      });
    } catch (err) {
      console.warn(`[stream] HLS upstream error kamera ${camera.id}: ${upstreamErrorName(err)}`);
      return fail("Stream tidak tersedia", 502, "STREAM_UNAVAILABLE");
    }

    if (upstream.status === 404) {
      await upstream.body?.cancel().catch(() => undefined);
      return fail("Stream tidak ditemukan", 404, "NOT_FOUND");
    }

    if (upstream.status === 416) {
      await upstream.body?.cancel().catch(() => undefined);
      const headers = new Headers();
      const contentRange = upstream.headers.get("content-range");
      if (contentRange) headers.set("Content-Range", contentRange);
      return new NextResponse(null, { status: 416, headers });
    }

    if (!upstream.ok) {
      await upstream.body?.cancel().catch(() => undefined);
      console.warn(`[stream] HLS upstream HTTP ${upstream.status} kamera ${camera.id}`);
      return fail("Stream tidak tersedia", 502, "STREAM_UNAVAILABLE");
    }

    const upstreamContentType = upstream.headers.get("content-type");
    const isPlaylist = isPlaylistPath(relativePath) || isPlaylistContentType(upstreamContentType);

    if (isPlaylist) {
      const declaredLength = Number(upstream.headers.get("content-length") || "0");
      if (Number.isFinite(declaredLength) && declaredLength > 2 * 1024 * 1024) {
        await upstream.body?.cancel().catch(() => undefined);
        return fail("Playlist terlalu besar", 502, "STREAM_UNAVAILABLE");
      }
      let text: string;
      try {
        text = await upstream.text();
      } catch (err) {
        console.warn(`[stream] HLS playlist read error kamera ${camera.id}: ${upstreamErrorName(err)}`);
        return fail("Stream tidak tersedia", 502, "STREAM_UNAVAILABLE");
      }
      if (text.length > 2 * 1024 * 1024) {
        return fail("Playlist terlalu besar", 502, "STREAM_UNAVAILABLE");
      }
      const rewritten = rewritePlaylist(text, params.id, cameraPath);
      return new NextResponse(rewritten, {
        status: 200,
        headers: {
          "Content-Type": PLAYLIST_CONTENT_TYPE,
          "Cache-Control": "no-store",
        },
      });
    }

    // Segmen video di-stream langsung (tidak di-buffer penuh di memori server).
    const responseHeaders = new Headers();
    responseHeaders.set("Content-Type", upstreamContentType || "application/octet-stream");
    responseHeaders.set("Cache-Control", SEGMENT_CACHE_CONTROL);
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) responseHeaders.set("Content-Range", contentRange);
    const acceptRanges = upstream.headers.get("accept-ranges");
    if (acceptRanges) responseHeaders.set("Accept-Ranges", acceptRanges);
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) responseHeaders.set("Content-Length", contentLength);

    const status = upstream.status === 206 ? 206 : 200;
    if (!upstream.body) {
      return fail("Stream tidak tersedia", 502, "STREAM_UNAVAILABLE");
    }
    return new NextResponse(upstream.body, { status, headers: responseHeaders });
  } catch (error) {
    return handleApiError(error);
  }
}
