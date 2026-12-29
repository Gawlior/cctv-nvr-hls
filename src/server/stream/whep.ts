/**
 * Pure helpers for WHEP signaling proxy.
 */

const WHEP_SESSION_RE = /^[A-Za-z0-9._-]+$/;
const MAX_SESSION_LENGTH = 256;

/** Check `Content-Type` media type is `application/sdp` (parameters allowed). */
export function isSdpContentType(value: string | null | undefined): boolean {
  if (!value) return false;
  const mediaType = value.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  return mediaType === "application/sdp";
}

/** Validate a session id coming from the query string. */
export function isValidWhepSession(value: string | null | undefined): value is string {
  if (!value) return false;
  if (value.length > MAX_SESSION_LENGTH) return false;
  if (value === "." || value === "..") return false;
  return WHEP_SESSION_RE.test(value);
}

/**
 * Extract the path portion of a Location value without URL dot-segment
 * normalization (so a malformed trailing `/..` is rejected instead of resolving
 * to an earlier segment).
 */
function locationPathname(value: string): string {
  const withoutQuery = value.split(/[?#]/, 1)[0] ?? "";
  const withScheme = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^/]*/.exec(withoutQuery);
  if (withScheme) return withoutQuery.slice(withScheme[0].length);
  if (withoutQuery.startsWith("//")) {
    const rest = withoutQuery.slice(2);
    const slashIndex = rest.indexOf("/");
    return slashIndex === -1 ? "" : rest.slice(slashIndex);
  }
  return withoutQuery;
}

/**
 * Extract the WHEP session id from MediaMTX's `Location` header.
 * Handles absolute URLs, root-relative paths and relative paths.
 */
export function extractWhepSession(location: string | null | undefined): string | null {
  if (!location) return null;
  const raw = location.trim();
  if (!raw) return null;

  const pathname = locationPathname(raw);
  const segments = pathname.split("/").filter((segment) => segment.length > 0);
  if (segments.length === 0) return null;

  const last = segments[segments.length - 1];
  if (!last) return null;

  let decoded = last;
  try {
    decoded = decodeURIComponent(last);
  } catch {
    decoded = last;
  }

  if (!isValidWhepSession(decoded)) return null;
  return decoded;
}

/** Build the public proxy `Location` header for a WHEP session. */
export function buildWhepProxyLocation(cameraId: string, session: string): string {
  return `/api/public/stream/${encodeURIComponent(cameraId)}/whep?session=${encodeURIComponent(session)}`;
}
