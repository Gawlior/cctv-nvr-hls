/**
 * Pure CORS helpers untuk `/api/public/*` (edge-safe, tanpa Node built-in).
 *
 * Allowlist berasal dari env `CORS_ALLOWED_ORIGINS` (origin persis, dipisah koma).
 * Origin adalah skema + host + port saja — path seperti `/cctv` BUKAN bagian origin.
 */

export const CORS_ALLOW_METHODS = "GET,HEAD,OPTIONS";
export const CORS_ALLOW_HEADERS = "Content-Type, Range, Accept, Origin";
export const CORS_MAX_AGE = "86400";

function normalizeOrigin(value: string): string {
  return value.trim().replace(/\/+$/, "").toLowerCase();
}

/** Parse `CORS_ALLOWED_ORIGINS` -> daftar origin unik & ternormalisasi (wildcard `*` dibuang). */
export function parseAllowedOrigins(raw: string | undefined | null): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const origin = normalizeOrigin(part);
    if (!origin || origin === "*" || seen.has(origin)) continue;
    seen.add(origin);
  }
  return [...seen];
}

/** True hanya bila `origin` persis ada di allowlist (case-insensitive, trailing slash diabaikan). */
export function isOriginAllowed(
  origin: string | null | undefined,
  allowed: readonly string[],
): boolean {
  if (!origin) return false;
  const candidate = normalizeOrigin(origin);
  if (!candidate || candidate === "*") return false;
  return allowed.some((entry) => normalizeOrigin(entry) === candidate);
}

/**
 * Header CORS untuk request normal: `Vary: Origin` selalu (respons bergantung pada
 * Origin, aman untuk cache), plus `Access-Control-Allow-Origin: <origin persis>`
 * hanya bila origin diizinkan. Tidak memakai `*` dan tidak mengirim credentials.
 */
export function corsHeaders(
  origin: string | null | undefined,
  allowed: readonly string[],
): Record<string, string> {
  const headers: Record<string, string> = { Vary: "Origin" };
  if (origin && isOriginAllowed(origin, allowed)) {
    headers["Access-Control-Allow-Origin"] = origin.trim();
  }
  return headers;
}

/** Header respons preflight (204). Origin asing hanya mendapat `Vary: Origin` tanpa header ACAO. */
export function preflightHeaders(
  origin: string | null | undefined,
  allowed: readonly string[],
): Record<string, string> {
  const headers = corsHeaders(origin, allowed);
  if (!headers["Access-Control-Allow-Origin"]) return headers;
  return {
    ...headers,
    "Access-Control-Allow-Methods": CORS_ALLOW_METHODS,
    "Access-Control-Allow-Headers": CORS_ALLOW_HEADERS,
    "Access-Control-Max-Age": CORS_MAX_AGE,
  };
}
