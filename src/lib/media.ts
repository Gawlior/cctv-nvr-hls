import type { CameraStreamLinks } from "@/lib/types";

/** Deterministic MediaMTX path for a camera. */
export function mediaMtxPath(cameraId: string): string {
  return `cam_${cameraId}`;
}

/** Relative stream URLs exposed by the backend proxy (same-origin). */
export function cameraStreamLinks(cameraId: string): CameraStreamLinks {
  const id = encodeURIComponent(cameraId);
  return {
    whepUrl: `/api/public/stream/${id}/whep`,
    hlsUrl: `/api/public/stream/${id}/hls`,
    path: mediaMtxPath(cameraId),
  };
}

export const MEDIAMTX_INTERNAL = {
  api: () => process.env.MEDIAMTX_API_URL || "http://127.0.0.1:9997",
  hls: () => process.env.MEDIAMTX_HLS_URL || "http://127.0.0.1:8888",
  webrtc: () => process.env.MEDIAMTX_WEBRTC_URL || "http://127.0.0.1:8889",
};
