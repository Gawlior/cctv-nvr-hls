/**
 * Pure helpers for the public HLS proxy (playlist rewriting + path safety).
 */

function stripSlashes(value: string): string {
  return value.replace(/^\/+|\/+$/g, "");
}

function proxyBase(cameraId: string): string {
  return `/api/public/stream/${encodeURIComponent(cameraId)}/hls`;
}

/**
 * Map one upstream playlist URI to the public proxy URL.
 * - Absolute http(s) URLs: take pathname after `/<cameraPath>/` (plus query).
 * - Root-relative paths: strip leading slash and `cameraPath` prefix.
 * - Relative URIs: keep as-is (plus query).
 */
function rewriteUri(uri: string, cameraId: string, cameraPath: string): string {
  const base = proxyBase(cameraId);
  const cleanCameraPath = stripSlashes(cameraPath);
  const trimmed = uri.trim();
  if (!trimmed) return uri;

  let remainder: string;

  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("//")) {
    let url: URL;
    try {
      url = new URL(trimmed.startsWith("//") ? `https:${trimmed}` : trimmed);
    } catch {
      return uri;
    }
    const pathname = stripSlashes(url.pathname);
    if (cleanCameraPath && pathname === cleanCameraPath) {
      remainder = "";
    } else if (cleanCameraPath && pathname.startsWith(`${cleanCameraPath}/`)) {
      remainder = pathname.slice(cleanCameraPath.length + 1);
    } else {
      remainder = pathname;
    }
    remainder += url.search;
  } else if (trimmed.startsWith("/")) {
    const stripped = trimmed.replace(/^\/+/, "");
    if (cleanCameraPath && stripped === cleanCameraPath) {
      remainder = "";
    } else if (cleanCameraPath && stripped.startsWith(`${cleanCameraPath}/`)) {
      remainder = stripped.slice(cleanCameraPath.length + 1);
    } else {
      remainder = stripped;
    }
  } else {
    remainder = trimmed;
  }

  if (!remainder) return `${base}/`;
  return `${base}/${remainder}`;
}

const URI_ATTRIBUTE_TAGS =
  /^#EXT-X-(?:MAP|MEDIA|I-FRAME-STREAM-INF|PART|PRELOAD-HINT|SESSION-DATA|SESSION-KEY|KEY|RENDITION-REPORT)\b/i;

/** Rewrite URI="..." attributes inside HLS tags (fMP4 init segments, audio, keys, dll). */
function rewriteUriAttributes(line: string, cameraId: string, cameraPath: string): string {
  return line.replace(/URI="([^"]*)"/g, (_match, uri: string) => {
    return `URI="${rewriteUri(uri, cameraId, cameraPath)}"`;
  });
}

/**
 * Rewrite an HLS playlist so every URI points to the public proxy route.
 * URI di tag `#EXT-X-MAP`, `#EXT-X-MEDIA`, `#EXT-X-KEY`, dll ikut dipetakan;
 * komentar lain dan baris kosong dipertahankan.
 */
export function rewritePlaylist(text: string, cameraId: string, cameraPath: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith("#")) {
        return URI_ATTRIBUTE_TAGS.test(trimmed)
          ? rewriteUriAttributes(line, cameraId, cameraPath)
          : line;
      }
      return rewriteUri(trimmed, cameraId, cameraPath);
    })
    .join("\n");
}

const WINDOWS_DRIVE = /^[A-Za-z]:/;

/**
 * Validate catch-all path segments from the client before joining them into an
 * upstream URL. Rejects traversal (`..` / `.`), slashes/backslashes, NUL and
 * encoded traversal characters.
 */
export function isValidHlsSegments(segments: string[]): boolean {
  if (!Array.isArray(segments)) return false;
  for (const segment of segments) {
    if (typeof segment !== "string" || segment.length === 0) return false;
    if (segment === "." || segment === "..") return false;
    if (segment.includes("/") || segment.includes("\\") || segment.includes("\0")) return false;
    if (/%2e|%2f|%5c/i.test(segment)) return false;
    if (WINDOWS_DRIVE.test(segment)) return false;
  }
  const rest = segments.join("/");
  if (rest.startsWith("/") || rest.startsWith("\\")) return false;
  if (rest.split("/").some((part) => part === "." || part === "..")) return false;
  return true;
}

/**
 * Build the upstream relative path for a proxy request. Empty path maps to the
 * HLS index playlist. Segments are percent-encoded again for safe fetching.
 */
export function buildHlsUpstreamPath(segments: string[]): string {
  if (!segments || segments.length === 0) return "index.m3u8";
  return segments.map((segment) => encodeURIComponent(segment)).join("/");
}

const HLS_INTEGER = /^\d{1,10}$/;
const HLS_SKIP = /^(?:YES|NO|v2)$/;

/**
 * Forward hanya parameter HLS yang dibutuhkan MediaMTX:
 * - `session`: mengaitkan playlist turunan/segmen dengan muxer aktif (tanpa ini 401).
 * - `_HLS_msn`, `_HLS_part`, `_HLS_skip`: query LL-HLS (blocking playlist reload / delta update).
 * Urutan keluaran deterministik: session, _HLS_msn, _HLS_part, _HLS_skip; query lain dibuang.
 */
export function safeHlsQuery(params: URLSearchParams): string {
  const out: string[] = [];

  const session = params.get("session");
  if (session && /^[A-Za-z0-9._-]{1,128}$/.test(session)) {
    out.push(`session=${encodeURIComponent(session)}`);
  }

  for (const key of ["_HLS_msn", "_HLS_part"] as const) {
    const value = params.get(key);
    if (value && HLS_INTEGER.test(value)) out.push(`${key}=${value}`);
  }

  const skip = params.get("_HLS_skip");
  if (skip && HLS_SKIP.test(skip)) out.push(`_HLS_skip=${skip}`);

  return out.length > 0 ? `?${out.join("&")}` : "";
}
