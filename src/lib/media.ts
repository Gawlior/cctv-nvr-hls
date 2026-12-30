/** Deterministic MediaMTX path for a camera. */
export function mediaMtxPath(cameraId: string): string {
  return `cam_${cameraId}`;
}

export const MEDIAMTX_INTERNAL = {
  api: () => process.env.MEDIAMTX_API_URL || "http://127.0.0.1:9997",
  hls: () => process.env.MEDIAMTX_HLS_URL || "http://127.0.0.1:8888",
  webrtc: () => process.env.MEDIAMTX_WEBRTC_URL || "http://127.0.0.1:8889",
};
