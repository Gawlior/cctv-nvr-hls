import net from "node:net";
import { createHash, randomBytes } from "node:crypto";
import { buildRtspUrl, type StreamType } from "@/lib/rtsp";

/**
 * Klien RTSP minimal (DESCRIBE + Digest/Basic auth) untuk:
 *  - verifikasi kredensial NVR (Test Koneksi),
 *  - auto-detect channel kamera (Scan Kamera).
 *
 * Tidak memakai ffmpeg agar bisa berjalan tanpa dependency eksternal.
 * Tidak pernah mengembalikan/mencetak URL berisi kredensial.
 */

export interface RtspProbeInput {
  host: string;
  port?: number;
  brand: string;
  username: string;
  password: string;
  channel: number;
  streamType?: StreamType;
  timeoutMs?: number;
  /** Hanya untuk test/internal: alamat koneksi TCP berbeda dari host di URL RTSP. */
  connectHost?: string;
}

export interface RtspProbeResult {
  reachable: boolean;
  authenticated: boolean;
  statusCode: number | null;
  statusText: string;
  latencyMs: number | null;
  tracks: string[];
  error?: string;
}

export interface DiscoverChannelsInput {
  host: string;
  port?: number;
  brand: string;
  username: string;
  password: string;
  maxChannels?: number;
  streamType?: StreamType;
  timeoutMs?: number;
  concurrency?: number;
  /** Hanya untuk test/internal. */
  connectHost?: string;
}

export interface DiscoveredChannel {
  channel: number;
  streamType: StreamType;
  suggestedName: string;
  rtspUrlMasked: string;
  tracks: string[];
}

export interface DiscoverChannelsResult {
  reachable: boolean;
  authenticated: boolean;
  statusCode: number | null;
  statusText: string;
  message: string;
  checkedChannels: number;
  found: DiscoveredChannel[];
  durationMs: number;
}

const DEFAULT_TIMEOUT_MS = 3000;
const DEFAULT_MAX_CHANNELS = 32;
const MAX_CHANNELS_LIMIT = 64;
const DEFAULT_CONCURRENCY = 4;

class RtspTimeoutError extends Error {
  constructor() {
    super("timeout");
    this.name = "RtspTimeoutError";
  }
}

interface RtspResponse {
  statusCode: number;
  statusText: string;
  headers: Map<string, string[]>;
  body: string;
  consumed: number;
}

interface AuthChallenge {
  scheme: "digest" | "basic";
  realm?: string;
  nonce?: string;
  qop?: string;
  opaque?: string;
  algorithm?: string;
}

function md5Hex(value: string): string {
  return createHash("md5").update(value).digest("hex");
}

function escapeQuoted(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function parseAuthHeader(header: string): Record<string, string> {
  const params: Record<string, string> = {};
  const regex = /(\w+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^,\s]+))/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(header)) !== null) {
    const key = match[1].toLowerCase();
    const raw = match[2] ?? match[3] ?? "";
    params[key] = raw.replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  return params;
}

/** Pilih tantangan Digest jika ada, jika tidak Basic. */
function pickAuthChallenge(headers: string[]): AuthChallenge | null {
  let basic: AuthChallenge | null = null;
  for (const header of headers) {
    const trimmed = header.trim();
    const digestIndex = trimmed.toLowerCase().indexOf("digest ");
    if (digestIndex >= 0) {
      const params = parseAuthHeader(trimmed.slice(digestIndex));
      return {
        scheme: "digest",
        realm: params.realm ?? "",
        nonce: params.nonce ?? "",
        qop: params.qop,
        opaque: params.opaque,
        algorithm: params.algorithm,
      };
    }
    if (/^basic\b/i.test(trimmed) && !basic) {
      basic = { scheme: "basic", realm: parseAuthHeader(trimmed).realm };
    }
  }
  return basic;
}

function buildAuthorization(
  challenge: AuthChallenge,
  method: string,
  uri: string,
  username: string,
  password: string,
): string | null {
  if (challenge.scheme === "basic") {
    return `Basic ${Buffer.from(`${username}:${password}`, "utf8").toString("base64")}`;
  }

  const realm = challenge.realm ?? "";
  const nonce = challenge.nonce ?? "";
  if (!nonce) return null;
  const algorithm = (challenge.algorithm || "MD5").toUpperCase();
  if (algorithm !== "MD5" && algorithm !== "MD5-SESS") return null;

  const qopOptions = (challenge.qop || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  const qop = qopOptions.includes("auth") ? "auth" : "";
  const cnonce = randomBytes(8).toString("hex");
  const nc = "00000001";

  let ha1 = md5Hex(`${username}:${realm}:${password}`);
  if (algorithm === "MD5-SESS") {
    ha1 = md5Hex(`${ha1}:${nonce}:${cnonce}`);
  }
  const ha2 = md5Hex(`${method}:${uri}`);
  const response = qop
    ? md5Hex(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`)
    : md5Hex(`${ha1}:${nonce}:${ha2}`);

  const parts = [
    `username="${escapeQuoted(username)}"`,
    `realm="${escapeQuoted(realm)}"`,
    `nonce="${escapeQuoted(nonce)}"`,
    `uri="${escapeQuoted(uri)}"`,
    `response="${response}"`,
  ];
  if (qop) {
    parts.push(`qop=${qop}`, `nc=${nc}`, `cnonce="${cnonce}"`);
  }
  if (challenge.opaque) parts.push(`opaque="${escapeQuoted(challenge.opaque)}"`);
  if (challenge.algorithm) parts.push(`algorithm=${challenge.algorithm}`);
  return `Digest ${parts.join(", ")}`;
}

function tryParseResponse(buffer: Buffer): RtspResponse | null {
  const crlfEnd = buffer.indexOf("\r\n\r\n");
  const lfEnd = buffer.indexOf("\n\n");
  let headerEnd = -1;
  let separatorLength = 4;
  if (crlfEnd >= 0 && (lfEnd < 0 || crlfEnd <= lfEnd)) {
    headerEnd = crlfEnd;
    separatorLength = 4;
  } else if (lfEnd >= 0) {
    headerEnd = lfEnd;
    separatorLength = 2;
  }
  if (headerEnd < 0) return null;

  const headerText = buffer.subarray(0, headerEnd).toString("utf8");
  const lines = headerText.split(/\r?\n/);
  const statusMatch = /^RTSP\/\d+(?:\.\d+)?\s+(\d{3})\s*(.*)$/i.exec(lines[0] ?? "");
  if (!statusMatch) return null;

  const statusCode = Number(statusMatch[1]);
  const statusText = statusMatch[2]?.trim() ?? "";
  const headers = new Map<string, string[]>();
  for (const line of lines.slice(1)) {
    const index = line.indexOf(":");
    if (index <= 0) continue;
    const key = line.slice(0, index).trim().toLowerCase();
    const value = line.slice(index + 1).trim();
    const existing = headers.get(key);
    if (existing) existing.push(value);
    else headers.set(key, [value]);
  }

  const contentLengthRaw = headers.get("content-length")?.[0] ?? "0";
  const contentLength = Number.isFinite(Number(contentLengthRaw))
    ? Math.max(0, Number(contentLengthRaw))
    : 0;
  const bodyStart = headerEnd + separatorLength;
  const total = bodyStart + contentLength;
  if (buffer.length < total) return null;

  const body = buffer.subarray(bodyStart, total).toString("utf8");
  return { statusCode, statusText, headers, body, consumed: total };
}

interface RtspTarget {
  host: string;
  port: number;
  uri: string;
  display: string;
}

function buildTarget(input: RtspProbeInput): RtspTarget {
  const port = input.port ?? 554;
  const full = buildRtspUrl({
    brand: input.brand,
    host: input.host,
    port,
    username: input.username,
    password: input.password,
    channel: input.channel,
    streamType: input.streamType ?? "sub",
  });
  const parsed = new URL(full);
  parsed.username = "";
  parsed.password = "";
  const uri = parsed.toString();
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  return { host, port: Number(parsed.port || port), uri, display: uri };
}

interface SocketRequestResult {
  response: RtspResponse;
  rest: Buffer;
}

function connectSocket(target: RtspTarget, timeoutMs: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (error: Error | null) => {
      if (settled) return;
      settled = true;
      socket.removeListener("connect", onConnect);
      socket.removeListener("error", onError);
      socket.removeListener("timeout", onTimeout);
      socket.setTimeout(0);
      if (error) {
        socket.destroy();
        reject(error);
      } else {
        resolve(socket);
      }
    };
    const onConnect = () => finish(null);
    const onError = (error: Error) => finish(error);
    const onTimeout = () => finish(new RtspTimeoutError());
    socket.once("connect", onConnect);
    socket.once("error", onError);
    socket.once("timeout", onTimeout);
    socket.setTimeout(timeoutMs);
    socket.connect({ host: target.host, port: target.port });
  });
}

function sendRtspRequest(
  socket: net.Socket,
  target: RtspTarget,
  method: string,
  cseq: number,
  authorization: string | null,
  leftover: Buffer,
  timeoutMs: number,
): Promise<SocketRequestResult> {
  return new Promise((resolve, reject) => {
    let buffer = leftover;
    let settled = false;
    const timer = setTimeout(() => {
      cleanup();
      reject(new RtspTimeoutError());
    }, timeoutMs);

    const cleanup = () => {
      clearTimeout(timer);
      socket.removeListener("data", onData);
      socket.removeListener("error", onError);
      socket.removeListener("close", onClose);
    };

    const onData = (chunk: Buffer) => {
      if (settled) return;
      buffer = Buffer.concat([buffer, chunk]);
      if (buffer.length > 2 * 1024 * 1024) {
        cleanup();
        settled = true;
        reject(new Error("Respons RTSP terlalu besar"));
        return;
      }
      const parsed = tryParseResponse(buffer);
      if (!parsed) return;
      settled = true;
      cleanup();
      resolve({ response: parsed, rest: buffer.subarray(parsed.consumed) });
    };
    const onError = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const onClose = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Koneksi RTSP ditutup oleh NVR"));
    };

    socket.on("data", onData);
    socket.once("error", onError);
    socket.once("close", onClose);

    const lines = [
      `${method} ${target.uri} RTSP/1.0`,
      `CSeq: ${cseq}`,
      "User-Agent: PortalCCTV/1.0",
      "Accept: application/sdp",
    ];
    if (authorization) lines.push(`Authorization: ${authorization}`);
    socket.write(`${lines.join("\r\n")}\r\n\r\n`);
  });
}

function extractTracks(sdp: string): string[] {
  const tracks = new Set<string>();
  const regex = /a=rtpmap:\d+\s+([^\s/]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(sdp)) !== null) {
    if (match[1]) tracks.add(match[1].toUpperCase());
  }
  return Array.from(tracks);
}

function describeStatus(code: number, statusText: string, authenticated: boolean): string {
  if (code === 200) return "Login RTSP berhasil (200 OK).";
  if (code === 401) return "NVR menolak username/password RTSP (401 Unauthorized).";
  if (code === 403) return "Akses RTSP ditolak (403 Forbidden). Periksa izin akun NVR.";
  if (code === 404 || code === 454) {
    return authenticated
      ? "Login RTSP berhasil, tetapi path kamera tidak ditemukan (404/454). Cek channel dan merek NVR."
      : `Path RTSP tidak ditemukan (${code} ${statusText || "Not Found"}). Cek channel dan merek NVR.`;
  }
  return `NVR membalas ${code} ${statusText}`.trim();
}

function sanitizeProbeError(error: unknown): string {
  if (error instanceof RtspTimeoutError) return "Timeout saat menghubungi RTSP NVR";
  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ECONNREFUSED") return "Koneksi RTSP ditolak (port tertutup / NVR menolak)";
    if (code === "EHOSTUNREACH" || code === "ENETUNREACH") return "Host NVR tidak dapat dijangkau";
    if (code === "ENOTFOUND") return "Host NVR tidak ditemukan";
    return error.message || "Gagal menghubungi RTSP NVR";
  }
  return "Gagal menghubungi RTSP NVR";
}

/**
 * Lakukan DESCRIBE ke RTSP NVR (dengan Digest/Basic auth) untuk memastikan
 * kredensial valid dan channel benar-benar bisa diakses.
 */
export async function probeRtsp(input: RtspProbeInput): Promise<RtspProbeResult> {
  const startedAt = Date.now();
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const failure = (error: string, reachable = false): RtspProbeResult => ({
    reachable,
    authenticated: false,
    statusCode: null,
    statusText: "",
    latencyMs: null,
    tracks: [],
    error,
  });

  let target: RtspTarget;
  try {
    target = buildTarget(input);
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Konfigurasi RTSP tidak valid");
  }

  let socket: net.Socket | null = null;
  let connected = false;
  try {
    const connectTarget = input.connectHost ? { ...target, host: input.connectHost } : target;
    socket = await connectSocket(connectTarget, timeoutMs);
    connected = true;

    let leftover: Buffer = Buffer.alloc(0);
    let cseq = 1;
    let result = await sendRtspRequest(socket, target, "DESCRIBE", cseq, null, leftover, timeoutMs);
    leftover = result.rest;

    // Beberapa NVR langsung 200 tanpa auth; sebagian besar mengembalikan 401.
    if (result.response.statusCode === 401) {
      const challengeHeaders = result.response.headers.get("www-authenticate") ?? [];
      let challenge = pickAuthChallenge(challengeHeaders);
      if (!challenge) {
        return {
          reachable: true,
          authenticated: false,
          statusCode: 401,
          statusText: result.response.statusText,
          latencyMs: Date.now() - startedAt,
          tracks: [],
          error: "NVR meminta autentikasi dengan skema yang tidak didukung",
        };
      }

      // Retry satu kali jika nonce kedaluwarsa (stale) dan server memberi nonce baru.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const authorization = buildAuthorization(
          challenge,
          "DESCRIBE",
          target.uri,
          input.username,
          input.password,
        );
        if (!authorization) {
          return {
            reachable: true,
            authenticated: false,
            statusCode: 401,
            statusText: result.response.statusText,
            latencyMs: Date.now() - startedAt,
            tracks: [],
            error: "Skema autentikasi RTSP tidak didukung (hanya Digest MD5/Basic)",
          };
        }
        cseq += 1;
        result = await sendRtspRequest(
          socket,
          target,
          "DESCRIBE",
          cseq,
          authorization,
          leftover,
          timeoutMs,
        );
        leftover = result.rest;
        if (result.response.statusCode !== 401) break;

        const nextChallenge = pickAuthChallenge(
          result.response.headers.get("www-authenticate") ?? [],
        );
        if (
          attempt === 1 ||
          !nextChallenge ||
          nextChallenge.nonce === challenge.nonce ||
          nextChallenge.scheme !== "digest"
        ) {
          break;
        }
        challenge = nextChallenge;
      }
    }

    const code = result.response.statusCode;
    const authenticated = code === 200 || (code !== 401 && code !== 403 && code !== 404 && code !== 454);
    const ok = code === 200;
    const message = describeStatus(code, result.response.statusText, authenticated);
    return {
      reachable: true,
      authenticated: ok ? true : authenticated,
      statusCode: code,
      statusText: result.response.statusText,
      latencyMs: Date.now() - startedAt,
      tracks: ok ? extractTracks(result.response.body) : [],
      ...(ok ? {} : { error: message }),
    };
  } catch (error) {
    return failure(sanitizeProbeError(error), connected);
  } finally {
    socket?.destroy();
  }
}

function buildMaskedUrl(input: {
  brand: string;
  host: string;
  port?: number;
  username: string;
  password: string;
  channel: number;
  streamType: StreamType;
}): string {
  return buildRtspUrl(input).replace(/(rtsp:\/\/)([^:/@]+):([^@]+)@/i, "$1***:***@");
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const current = nextIndex;
      nextIndex += 1;
      if (current >= items.length) return;
      results[current] = await mapper(items[current]);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Scan channel 1..maxChannels untuk menemukan kamera yang benar-benar bisa
 * di-DESCRIBE. Channel 1 dicek lebih dulu agar kredensial salah langsung gagal.
 */
export async function discoverNvrChannels(
  input: DiscoverChannelsInput,
): Promise<DiscoverChannelsResult> {
  const startedAt = Date.now();
  const maxChannels = Math.min(
    MAX_CHANNELS_LIMIT,
    Math.max(1, Math.trunc(input.maxChannels ?? DEFAULT_MAX_CHANNELS)),
  );
  const streamType: StreamType = input.streamType === "main" ? "main" : "sub";
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const concurrency = Math.min(8, Math.max(1, Math.trunc(input.concurrency ?? DEFAULT_CONCURRENCY)));

  const emptyResult = (
    fields: Partial<DiscoverChannelsResult> & { message: string; reachable: boolean },
  ): DiscoverChannelsResult => ({
    authenticated: false,
    statusCode: null,
    statusText: "",
    checkedChannels: 1,
    found: [],
    durationMs: Date.now() - startedAt,
    ...fields,
  });

  const baseProbe = {
    host: input.host,
    port: input.port,
    brand: input.brand,
    username: input.username,
    password: input.password,
    streamType,
    timeoutMs,
    connectHost: input.connectHost,
  };

  const first = await probeRtsp({ ...baseProbe, channel: 1 });
  if (!first.reachable) {
    return emptyResult({
      reachable: false,
      statusCode: first.statusCode,
      statusText: first.statusText,
      message: first.error ?? "NVR tidak dapat dijangkau via RTSP",
    });
  }
  if (first.statusCode === 401) {
    return emptyResult({
      reachable: true,
      authenticated: false,
      statusCode: 401,
      statusText: first.statusText,
      message: first.error ?? "NVR menolak username/password RTSP (401 Unauthorized).",
    });
  }

  const results = new Map<number, RtspProbeResult>();
  results.set(1, first);

  if (maxChannels > 1) {
    const channels = Array.from({ length: maxChannels - 1 }, (_, index) => index + 2);
    const scanned = await mapWithConcurrency(channels, concurrency, async (channel) => ({
      channel,
      result: await probeRtsp({ ...baseProbe, channel }),
    }));
    for (const item of scanned) results.set(item.channel, item.result);
  }

  let authenticated = first.authenticated;
  let resultStatusCode = first.statusCode;
  let resultStatusText = first.statusText;
  const found: DiscoveredChannel[] = [];
  for (let channel = 1; channel <= maxChannels; channel += 1) {
    const probe = results.get(channel);
    if (!probe) continue;
    if (probe.authenticated) authenticated = true;
    if (probe.statusCode !== 200) continue;
    if (found.length === 0) {
      resultStatusCode = 200;
      resultStatusText = probe.statusText;
    }
    found.push({
      channel,
      streamType,
      suggestedName: `Kamera ${channel}`,
      rtspUrlMasked: buildMaskedUrl({
        brand: input.brand,
        host: input.host,
        port: input.port,
        username: input.username,
        password: input.password,
        channel,
        streamType,
      }),
      tracks: probe.tracks,
    });
  }

  let message: string;
  if (found.length > 0) {
    message = `Ditemukan ${found.length} kamera dari channel 1–${maxChannels}.`;
  } else if (authenticated) {
    message = `Login RTSP berhasil, tetapi tidak ada kamera yang merespons di channel 1–${maxChannels}. Cek channel/brand NVR.`;
  } else {
    message = `Tidak ada kamera terdeteksi di channel 1–${maxChannels}. Pastikan kredensial dan merek NVR benar.`;
  }

  return {
    reachable: true,
    authenticated,
    statusCode: resultStatusCode,
    statusText: resultStatusText,
    message,
    checkedChannels: maxChannels,
    found,
    durationMs: Date.now() - startedAt,
  };
}
