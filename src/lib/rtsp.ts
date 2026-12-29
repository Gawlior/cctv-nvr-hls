export type NvrBrand = "dahua" | "hikvision" | "hanwha" | "generic";
export type StreamType = "main" | "sub";

export interface RtspUrlInput {
  brand: string;
  host: string;
  port?: number;
  username: string;
  password: string;
  channel: number;
  streamType?: StreamType;
}

export const SUPPORTED_BRANDS: NvrBrand[] = ["dahua", "hikvision", "hanwha", "generic"];

function encodeCred(value: string) {
  return encodeURIComponent(value);
}

function ipv4Octets(host: string): number[] | null {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return null;
  const octets = match.slice(1).map((part) => Number(part));
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return null;
  return octets;
}

function isForbiddenIpv4(octets: number[]): boolean {
  const [a, b] = octets;
  if (a === 0 || a === 127) return true; // unspecified / loopback
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a >= 224) return true; // multicast + reserved + broadcast
  return false;
}

function isForbiddenIpv6(bare: string): boolean {
  const lower = bare.toLowerCase();
  if (lower === "::" || lower === "::1") return true;
  if (lower === "0:0:0:0:0:0:0:0" || lower === "0:0:0:0:0:0:0:1") return true;
  if (/^fe[89ab]/.test(lower)) return true; // link-local fe80::/10
  if (/^ff/.test(lower)) return true; // multicast
  return false;
}

/**
 * Validate and normalize a host entered for an NVR / RTSP source.
 * Accepts a bare hostname, IPv4, bracketed IPv6, or `rtsp://host` (stripped).
 * Rejects userinfo, paths, query strings, embedded ports, loopback, link-local
 * and metadata endpoints to prevent SSRF from operator-controlled inputs.
 */
export function normalizeNvrHost(host: string): string {
  let h = (host || "").trim();
  h = h.replace(/^rtsp:\/\//i, "").replace(/\/+$/, "");
  if (!h) throw new Error("Host wajib diisi");
  if (/[\s/\\@?#]/.test(h)) {
    throw new Error("Host tidak boleh memuat path, kredensial, atau karakter khusus");
  }

  let bare = h;
  let bracketed = false;
  if (h.startsWith("[") && h.endsWith("]")) {
    bracketed = true;
    bare = h.slice(1, -1);
  } else if (h.includes(":")) {
    throw new Error("Host tidak boleh memuat port; isi field port secara terpisah");
  }
  if (!bare || bare.length > 253) throw new Error("Host tidak valid");

  const lower = bare.toLowerCase();
  if (
    lower === "localhost" ||
    lower.replace(/\.$/, "") === "localhost" ||
    lower.endsWith(".localhost") ||
    lower === "metadata.google.internal" ||
    lower === "metadata"
  ) {
    throw new Error("Host loopback/metadata tidak diizinkan");
  }

  const ipv4 = ipv4Octets(bare);
  if (ipv4) {
    // If it looks like an IPv4 literal (4 dot-separated numeric groups) but is
    // malformed, reject it rather than treating it as a hostname.
    if (isForbiddenIpv4(ipv4)) {
      throw new Error("Host loopback/link-local/multicast tidak diizinkan");
    }
    return bare;
  }
  if (/^\d+(\.\d+){1,3}$/.test(bare)) {
    throw new Error("Alamat IPv4 tidak valid");
  }
  // Cegah bentuk IP alternatif yang bisa menunjuk loopback (decimal/hex).
  if (/^\d+$/.test(bare) || /^0x[0-9a-f]+$/i.test(bare)) {
    throw new Error("Host tidak valid");
  }

  if (bare.includes(":")) {
    const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(bare);
    if (mapped) {
      const octets = ipv4Octets(mapped[1]);
      if (!octets) throw new Error("Alamat IPv6 tidak valid");
      if (isForbiddenIpv4(octets)) {
        throw new Error("Host loopback/link-local/multicast tidak diizinkan");
      }
      return `[${bare}]`;
    }
    if (!/^[0-9a-f:]+$/i.test(bare) || bare.split("::").length > 2) {
      throw new Error("Alamat IPv6 tidak valid");
    }
    if (isForbiddenIpv6(bare)) {
      throw new Error("Host loopback/link-local/multicast tidak diizinkan");
    }
    return bracketed ? `[${bare}]` : `[${bare}]`;
  }

  const hostnamePattern =
    /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.?$/;
  if (!hostnamePattern.test(bare)) {
    throw new Error("Host tidak valid");
  }
  return bare;
}

/** Validate a full manual RTSP URL override (scheme must be rtsp:// and host safe). */
export function assertSafeRtspUrl(url: string): string {
  const trimmed = (url || "").trim();
  if (!trimmed) throw new Error("URL RTSP wajib diisi");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("URL RTSP tidak valid");
  }
  if (parsed.protocol !== "rtsp:") {
    throw new Error("URL RTSP harus memakai skema rtsp://");
  }
  if (!parsed.hostname) throw new Error("URL RTSP tidak memiliki host");
  // puzzle: URL.hostname keeps brackets for IPv6; normalizeNvrHost handles both.
  normalizeNvrHost(parsed.hostname);
  if (parsed.port) {
    const port = Number(parsed.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error("Port RTSP tidak valid");
    }
  }
  return trimmed;
}

/**
 * Build a full RTSP URL for the given NVR brand.
 * Channel is 1-based (as displayed on NVR UIs).
 */
export function buildRtspUrl(input: RtspUrlInput): string {
  const brand = (input.brand || "generic").toLowerCase() as NvrBrand;
  const host = normalizeNvrHost(input.host);
  const port = input.port ?? 554;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Port RTSP tidak valid");
  }
  const channel = Math.max(1, Math.trunc(input.channel));
  const stream = input.streamType === "main" ? "main" : "sub";
  const creds = `${encodeCred(input.username)}:${encodeCred(input.password)}`;
  const base = `rtsp://${creds}@${host}:${port}`;

  switch (brand) {
    case "dahua":
      return `${base}/cam/realmonitor?channel=${channel}&subtype=${stream === "main" ? 0 : 1}`;
    case "hikvision":
      return `${base}/Streaming/channels/${channel}${stream === "main" ? "01" : "02"}`;
    case "hanwha":
      // Hanwha channel N starts at 0 in the URL while NVR UI is 1-based.
      return `${base}/LiveChannel/${channel - 1}-1/media.smp/profile=${stream === "main" ? 1 : 2}`;
    case "generic":
    default:
      return `${base}/ch${channel}/${stream}`;
  }
}

/** Mask credentials for logs/UI. */
export function maskRtspUrl(url: string): string {
  return url.replace(/(rtsp?:\/\/)([^:/@]+):([^@]+)@/i, "$1***:***@");
}

/** Redact credentials embedded in any URL string. */
export function redactCredentials(value: string): string {
  return value.replace(/(\w+:\/\/)([^:/@\s]+):([^@\s]+)@/gi, "$1***:***@");
}
