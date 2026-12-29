export type PlaybackMode = "auto" | "webrtc" | "hls";

/**
 * Hostname publik (domain/Cloud/Tunnel) tidak bisa menjangkau media WebRTC
 * yang di-advertise MediaMTX (loopback/LAN), jadi pakai HLS lewat HTTP.
 * Host lokal/LAN/private tetap memakai WebRTC lebih dulu.
 */
export function isPublicHostname(hostname: string | null | undefined): boolean {
  if (!hostname) return false;
  const host = hostname.trim().replace(/^\[/, "").replace(/\]$/, "").toLowerCase();
  if (!host) return false;
  if (host === "localhost" || host === "::1" || host === "0.0.0.0" || host === "::") {
    return false;
  }

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    return true;
  }

  if (!host.includes(".")) return false;
  if (host.endsWith(".local") || host.endsWith(".lan") || host.endsWith(".internal")) {
    return false;
  }
  if (host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) {
    return false;
  }
  return true;
}

/**
 * Tentukan mode pemutaran efektif.
 * - mode eksplisit (webrtc/hls): dipakai apa adanya.
 * - mode auto pada hostname publik: gunakan HLS agar bisa lewat tunnel/CDN.
 * - mode auto pada host lokal/LAN: tetap WebRTC (fallback HLS ditangani player).
 */
export function resolvePlaybackMode(
  mode: PlaybackMode,
  hostname?: string | null,
): PlaybackMode {
  if (mode !== "auto") return mode;
  if (!hostname) return mode;
  return isPublicHostname(hostname) ? "hls" : "auto";
}
