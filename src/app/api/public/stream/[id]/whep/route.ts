import { NextResponse, type NextRequest } from "next/server";
import { fail, getClientIp, handleApiError } from "@/lib/http";
import { MEDIAMTX_INTERNAL, mediaMtxPath } from "@/lib/media";
import { applyRateLimitHeaders, checkRateLimit } from "@/server/rate-limit";
import { findPublicActiveCamera } from "@/server/stream/camera";
import {
  buildWhepProxyLocation,
  extractWhepSession,
  isSdpContentType,
  isValidWhepSession,
} from "@/server/stream/whep";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WHEP_POST_TIMEOUT_MS = 15_000;
const WHEP_DELETE_TIMEOUT_MS = 10_000;
const MAX_SDP_BYTES = 64 * 1024;
const WHEP_RATE_LIMIT = 120; // per menit per IP
const WHEP_RATE_WINDOW_MS = 60_000;

function webrtcBase(): string {
  return MEDIAMTX_INTERNAL.webrtc().replace(/\/+$/, "");
}

function upstreamErrorName(err: unknown): string {
  return err instanceof Error ? err.name : "error";
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`stream:whep:${ip}`, WHEP_RATE_LIMIT, WHEP_RATE_WINDOW_MS);
    if (!rate.allowed) {
      const res = fail("Terlalu banyak permintaan stream", 429, "RATE_LIMITED");
      applyRateLimitHeaders(res.headers, rate, WHEP_RATE_LIMIT, true);
      return res;
    }

    const camera = await findPublicActiveCamera(params.id);
    if (!camera) return fail("Kamera tidak ditemukan", 404, "NOT_FOUND");

    if (!isSdpContentType(req.headers.get("content-type"))) {
      return fail("Content-Type harus application/sdp", 400, "BAD_REQUEST");
    }

    const declaredLength = Number(req.headers.get("content-length") || "0");
    if (Number.isFinite(declaredLength) && declaredLength > MAX_SDP_BYTES) {
      return fail("Body SDP terlalu besar", 413, "PAYLOAD_TOO_LARGE");
    }

    let sdp: string;
    try {
      sdp = await req.text();
    } catch {
      return fail("Body SDP tidak dapat dibaca", 400, "BAD_REQUEST");
    }
    if (Buffer.byteLength(sdp, "utf8") > MAX_SDP_BYTES) {
      return fail("Body SDP terlalu besar", 413, "PAYLOAD_TOO_LARGE");
    }
    if (!sdp.trim()) {
      return fail("Body SDP kosong", 400, "BAD_REQUEST");
    }

    const cameraPath = mediaMtxPath(camera.id);
    const upstreamUrl = `${webrtcBase()}/${encodeURIComponent(cameraPath)}/whep`;

    let upstream: Response;
    try {
      upstream = await fetch(upstreamUrl, {
        method: "POST",
        headers: { "Content-Type": "application/sdp" },
        body: sdp,
        cache: "no-store",
        signal: AbortSignal.timeout(WHEP_POST_TIMEOUT_MS),
      });
    } catch (err) {
      console.warn(`[stream] WHEP upstream error kamera ${camera.id}: ${upstreamErrorName(err)}`);
      return fail("Stream tidak tersedia", 502, "STREAM_UNAVAILABLE");
    }

    if (upstream.status !== 200 && upstream.status !== 201) {
      await upstream.body?.cancel().catch(() => undefined);
      console.warn(`[stream] WHEP upstream HTTP ${upstream.status} kamera ${camera.id}`);
      return fail("Stream tidak tersedia", 502, "STREAM_UNAVAILABLE");
    }

    let answer: string;
    try {
      answer = await upstream.text();
    } catch (err) {
      console.warn(`[stream] WHEP upstream body error kamera ${camera.id}: ${upstreamErrorName(err)}`);
      return fail("Stream tidak tersedia", 502, "STREAM_UNAVAILABLE");
    }
    if (!answer.trim() || answer.length > MAX_SDP_BYTES) {
      console.warn(`[stream] WHEP upstream body kosong/terlalu besar kamera ${camera.id}`);
      return fail("Stream tidak tersedia", 502, "STREAM_UNAVAILABLE");
    }

    const session = extractWhepSession(upstream.headers.get("location"));
    const headers = new Headers({
      "Content-Type": "application/sdp",
      "Cache-Control": "no-store",
    });
    if (session) {
      headers.set("Location", buildWhepProxyLocation(camera.id, session));
    } else {
      console.warn(`[stream] WHEP upstream tanpa session id valid kamera ${camera.id}`);
    }

    return new NextResponse(answer, {
      status: upstream.status,
      headers,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const camera = await findPublicActiveCamera(params.id);
    if (!camera) return fail("Kamera tidak ditemukan", 404, "NOT_FOUND");

    const session = req.nextUrl.searchParams.get("session");
    if (!isValidWhepSession(session)) {
      return fail("Parameter session tidak valid", 400, "BAD_REQUEST");
    }

    const cameraPath = mediaMtxPath(camera.id);
    const upstreamUrl = `${webrtcBase()}/${encodeURIComponent(cameraPath)}/whep/${encodeURIComponent(session)}`;

    try {
      const upstream = await fetch(upstreamUrl, {
        method: "DELETE",
        cache: "no-store",
        signal: AbortSignal.timeout(WHEP_DELETE_TIMEOUT_MS),
      });
      await upstream.body?.cancel().catch(() => undefined);
      if ((upstream.status >= 200 && upstream.status < 300) || upstream.status === 404) {
        return new NextResponse(null, { status: 204 });
      }
      console.warn(`[stream] WHEP DELETE upstream HTTP ${upstream.status} kamera ${camera.id}`);
      return fail("Stream tidak tersedia", 502, "STREAM_UNAVAILABLE");
    } catch (err) {
      console.warn(`[stream] WHEP DELETE upstream error kamera ${camera.id}: ${upstreamErrorName(err)}`);
      return fail("Stream tidak tersedia", 502, "STREAM_UNAVAILABLE");
    }
  } catch (error) {
    return handleApiError(error);
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: { Allow: "POST, DELETE, OPTIONS" },
  });
}
