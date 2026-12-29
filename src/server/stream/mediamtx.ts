/**
 * MediaMTX API v3 client.
 *
 * All public functions are resilient: they never throw to callers and never log
 * RTSP credentials. Network/API failures are returned as `{ ok: false, error }`
 * or an empty snapshot so camera CRUD / health checks can degrade gracefully.
 */

import { redactCredentials } from "@/lib/rtsp";

export interface MediaMtxPathStatus {
  path: string;
  ready: boolean;
  readers: number;
  tracks?: string[];
  bytesReceived?: number;
}

export interface UpsertPathResult {
  ok: boolean;
  error?: string;
}

export interface RemovePathResult {
  ok: boolean;
  error?: string;
}

export type MediaMtxErrorCode = "CONFIG" | "NETWORK" | "TIMEOUT" | "HTTP";

export class MediaMtxError extends Error {
  readonly status?: number;
  readonly code: MediaMtxErrorCode;

  constructor(message: string, options: { status?: number; code?: MediaMtxErrorCode } = {}) {
    super(message);
    this.name = "MediaMtxError";
    this.status = options.status;
    this.code = options.code ?? "CONFIG";
  }
}

export function isMediaMtxError(value: unknown): value is MediaMtxError {
  return value instanceof MediaMtxError;
}

const PATH_TIMEOUT_MS = 4000;
const SNAPSHOT_TIMEOUT_MS = 5000;

function apiBase(): string {
  return (process.env.MEDIAMTX_API_URL || "http://127.0.0.1:9997").replace(/\/+$/, "");
}

/** Percent-encode a path segment; returns null for malformed strings (e.g. lone surrogates). */
function safeEncodePath(value: string): string | null {
  try {
    return encodeURIComponent(value);
  } catch {
    return null;
  }
}

function truncate(value: string, max = 200): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function sanitizeText(value: string, max = 200): string {
  return truncate(redactCredentials(value).replace(/\s+/g, " ").trim(), max);
}

function toMediaMtxError(err: unknown): MediaMtxError {
  if (isMediaMtxError(err)) return err;
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return new MediaMtxError("MediaMTX timeout", { code: "TIMEOUT" });
    }
    const cause = (err as { cause?: { code?: unknown } }).cause;
    const causeCode =
      cause && typeof cause === "object" && typeof cause.code === "string" ? cause.code : "";
    const detail = sanitizeText(err.message, 120);
    const suffix = [detail, causeCode].filter(Boolean).join(" / ");
    return new MediaMtxError(
      suffix ? `MediaMTX tidak dapat dihubungi: ${suffix}` : "MediaMTX tidak dapat dihubungi",
      { code: "NETWORK" },
    );
  }
  return new MediaMtxError("MediaMTX tidak dapat dihubungi", { code: "NETWORK" });
}

async function safeFetch(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw toMediaMtxError(err);
  }
}

async function drain(res: Response): Promise<void> {
  try {
    await res.arrayBuffer();
  } catch {
    // ignore body read errors on discarded responses
  }
}

async function readErrorDetail(res: Response): Promise<string> {
  try {
    const text = await res.text();
    return sanitizeText(text, 160);
  } catch {
    return "";
  }
}

async function httpFailure(action: string, res: Response): Promise<MediaMtxError> {
  const detail = await readErrorDetail(res);
  const message = detail
    ? `MediaMTX ${action} gagal (HTTP ${res.status}): ${detail}`
    : `MediaMTX ${action} gagal (HTTP ${res.status})`;
  return new MediaMtxError(message, { status: res.status, code: "HTTP" });
}

type PathAttempt = {
  method: "POST" | "PATCH";
  endpoint: "add" | "patch" | "replace";
};

/**
 * Cek apakah path sudah ada di konfigurasi MediaMTX.
 * - true  : path ada -> cukup PATCH (hindari log ERR "path already exists").
 * - false : path belum ada -> POST add.
 * - null  : endpoint/API bermasalah -> coba PATCH dulu lalu fallback.
 */
async function configPathExists(base: string, encodedPath: string): Promise<boolean | null> {
  try {
    const res = await safeFetch(
      `${base}/v3/config/paths/get/${encodedPath}`,
      { method: "GET", headers: { Accept: "application/json" } },
      PATH_TIMEOUT_MS,
    );
    await drain(res);
    if (res.ok) return true;
    if (res.status === 404) return false;
    return null;
  } catch {
    return null;
  }
}

/**
 * Create or update a path in MediaMTX.
 * Memilih endpoint berdasarkan apakah path sudah ada (GET config), lalu
 * fallback ke endpoint lain bila gagal.
 */
export async function upsertCameraPath(input: {
  path: string;
  rtspUrl: string;
  sourceOnDemand?: boolean;
  /** Bila pemanggil sudah tahu path ada/belum (mis. resync), lewati GET config. */
  knownExists?: boolean;
}): Promise<UpsertPathResult> {
  const path = typeof input?.path === "string" ? input.path.trim() : "";
  if (!path) return { ok: false, error: "Path MediaMTX kosong" };
  if (typeof input?.rtspUrl !== "string" || !input.rtspUrl.trim()) {
    return { ok: false, error: "URL RTSP kosong" };
  }

  const encodedPath = safeEncodePath(path);
  if (!encodedPath) return { ok: false, error: "Path MediaMTX tidak valid" };
  const base = apiBase();
  const headers = { "Content-Type": "application/json", Accept: "application/json" };
  const body = JSON.stringify({
    source: input.rtspUrl,
    sourceOnDemand: input.sourceOnDemand ?? true,
    rtspTransport: "tcp",
  });
  const addAttempt: PathAttempt = { method: "POST", endpoint: "add" };
  const patchAttempt: PathAttempt = { method: "PATCH", endpoint: "patch" };
  const replaceAttempt: PathAttempt = { method: "POST", endpoint: "replace" };

  const exists =
    typeof input.knownExists === "boolean"
      ? input.knownExists
      : await configPathExists(base, encodedPath);
  const attempts: ReadonlyArray<PathAttempt> =
    exists === true
      ? [patchAttempt, replaceAttempt, addAttempt]
      : exists === false
        ? [addAttempt, patchAttempt, replaceAttempt]
        : [patchAttempt, addAttempt, replaceAttempt];

  let lastError = "MediaMTX tidak dapat dihubungi";

  for (const attempt of attempts) {
    const url = `${base}/v3/config/paths/${attempt.endpoint}/${encodedPath}`;
    try {
      const res = await safeFetch(url, { method: attempt.method, headers, body }, PATH_TIMEOUT_MS);
      if (res.ok) {
        await drain(res);
        return { ok: true };
      }
      const failure = await httpFailure(`upsert path (${attempt.endpoint})`, res);
      lastError = failure.message;
    } catch (err) {
      lastError = sanitizeText(toMediaMtxError(err).message);
    }
  }

  const message = sanitizeText(lastError);
  console.warn(`[mediamtx] upsert path ${path} gagal: ${message}`);
  return { ok: false, error: message };
}

/** Delete a path from MediaMTX. A 404 response is treated as success. */
export async function removeCameraPath(path: string): Promise<RemovePathResult> {
  const target = typeof path === "string" ? path.trim() : "";
  if (!target) return { ok: false, error: "Path MediaMTX kosong" };
  const encodedPath = safeEncodePath(target);
  if (!encodedPath) return { ok: false, error: "Path MediaMTX tidak valid" };

  const url = `${apiBase()}/v3/config/paths/delete/${encodedPath}`;
  try {
    const res = await safeFetch(url, { method: "DELETE", headers: { Accept: "application/json" } }, PATH_TIMEOUT_MS);
    if (res.ok || res.status === 404) {
      await drain(res);
      return { ok: true };
    }
    const failure = await httpFailure("hapus path", res);
    const message = sanitizeText(failure.message);
    console.warn(`[mediamtx] hapus path ${target} gagal: ${message}`);
    return { ok: false, error: message };
  } catch (err) {
    const message = sanitizeText(toMediaMtxError(err).message);
    console.warn(`[mediamtx] hapus path ${target} gagal: ${message}`);
    return { ok: false, error: message };
  }
}

function parseNonNegativeNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, value);
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.max(0, parsed);
  }
  return undefined;
}

/** Count readers from an array, number, numeric string or object/map shape. */
export function countReaders(value: unknown): number {
  if (Array.isArray(value)) return value.length;
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, Math.trunc(value));
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.max(0, Math.trunc(parsed));
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items.length;
    if (typeof obj.count === "number" && Number.isFinite(obj.count)) {
      return Math.max(0, Math.trunc(obj.count));
    }
    if (typeof obj.length === "number" && Number.isFinite(obj.length)) {
      return Math.max(0, Math.trunc(obj.length));
    }
    return Object.keys(obj).length;
  }
  return 0;
}

function parseTracks(value: unknown): string[] | undefined {
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === "string");
  }
  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>);
  }
  return undefined;
}

function pickPathName(obj: Record<string, unknown>, fallbackName?: string): string | null {
  for (const candidate of [obj.name, obj.path, fallbackName]) {
    if (typeof candidate === "string" && candidate.trim().length > 0) return candidate;
  }
  return null;
}

/** Defensively parse a single MediaMTX path/runtime status object. */
export function parseMediaMtxPathStatus(
  raw: unknown,
  fallbackName?: string,
): MediaMtxPathStatus | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const path = pickPathName(obj, fallbackName);
  if (!path) return null;

  const ready = obj.ready === true;
  const readers = countReaders(obj.readers);
  const tracks = parseTracks(obj.tracks);
  const bytesReceived = parseNonNegativeNumber(obj.bytesReceived);

  return {
    path,
    ready,
    readers,
    ...(tracks !== undefined ? { tracks } : {}),
    ...(bytesReceived !== undefined ? { bytesReceived } : {}),
  };
}

interface SnapshotEntry {
  item: unknown;
  key?: string;
}

function collectSnapshotItems(payload: unknown): SnapshotEntry[] {
  if (Array.isArray(payload)) return payload.map((item) => ({ item }));
  if (!payload || typeof payload !== "object") return [];

  const obj = payload as Record<string, unknown>;
  for (const candidate of [obj.items, obj.paths, obj.data]) {
    if (Array.isArray(candidate)) return candidate.map((item) => ({ item }));
    if (candidate && typeof candidate === "object") {
      return Object.entries(candidate as Record<string, unknown>).map(([key, item]) => ({
        item,
        key,
      }));
    }
  }

  // Single path object (e.g. direct response of /v3/paths/get/{name})
  if (typeof obj.name === "string" || typeof obj.path === "string") return [{ item: obj }];
  return [];
}

/**
 * Parse `/v3/paths/list` response (or a map/array variant) into a Map keyed by path.
 */
export function parsePathsSnapshotPayload(payload: unknown): Map<string, MediaMtxPathStatus> {
  const result = new Map<string, MediaMtxPathStatus>();
  for (const entry of collectSnapshotItems(payload)) {
    const status = parseMediaMtxPathStatus(entry.item, entry.key);
    if (status) result.set(status.path, status);
  }
  return result;
}

/** Fetch all runtime path statuses. Never throws; returns an empty Map on failure. */
export async function getPathsSnapshot(): Promise<Map<string, MediaMtxPathStatus>> {
  try {
    const res = await safeFetch(
      `${apiBase()}/v3/paths/list?itemsPerPage=1000`,
      { method: "GET", headers: { Accept: "application/json" } },
      SNAPSHOT_TIMEOUT_MS,
    );
    if (!res.ok) {
      await drain(res);
      console.warn(`[mediamtx] gagal mengambil snapshot paths (HTTP ${res.status})`);
      return new Map();
    }
    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      console.warn("[mediamtx] gagal mem-parse snapshot paths (bukan JSON)");
      return new Map();
    }
    return parsePathsSnapshotPayload(payload);
  } catch (err) {
    console.warn(`[mediamtx] gagal mengambil snapshot paths: ${sanitizeText(toMediaMtxError(err).message)}`);
    return new Map();
  }
}

/** Fetch status for one path via `/v3/paths/get`, falling back to the list snapshot. */
export async function getCameraPathStatus(path: string): Promise<MediaMtxPathStatus | null> {
  const target = typeof path === "string" ? path.trim() : "";
  if (!target) return null;
  const encodedPath = safeEncodePath(target);
  if (!encodedPath) return null;

  try {
    const res = await safeFetch(
      `${apiBase()}/v3/paths/get/${encodedPath}`,
      { method: "GET", headers: { Accept: "application/json" } },
      PATH_TIMEOUT_MS,
    );
    if (res.status === 404) {
      await drain(res);
      return null;
    }
    if (res.ok) {
      let payload: unknown = null;
      try {
        payload = await res.json();
      } catch {
        payload = null;
      }
      const direct = parseMediaMtxPathStatus(payload, target);
      if (direct) return direct;
    } else {
      await drain(res);
    }
  } catch {
    // fall through to snapshot fallback
  }

  const snapshot = await getPathsSnapshot();
  return snapshot.get(target) ?? null;
}

/** Cek cepat apakah Control API MediaMTX dapat dihubungi. */
export async function probeMediaMtx(): Promise<boolean> {
  try {
    const res = await fetch(`${apiBase()}/v3/paths/list?itemsPerPage=1`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    await drain(res);
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Parse `/v3/config/paths/list` payload into a map of path name -> source URL.
 * Defensive: supports `{items:[...]}`, map, array, or nested data shapes.
 */
export function parseConfiguredPathSourcesPayload(payload: unknown): Map<string, string> {
  const result = new Map<string, string>();
  for (const entry of collectSnapshotItems(payload)) {
    if (!entry.item || typeof entry.item !== "object" || Array.isArray(entry.item)) continue;
    const obj = entry.item as Record<string, unknown>;
    const name = pickPathName(obj, entry.key);
    if (!name) continue;
    const source = typeof obj.source === "string" ? obj.source : "";
    result.set(name, source);
  }
  return result;
}

/**
 * Ambil konfigurasi path (termasuk source RTSP) dari Control API MediaMTX.
 * Mengembalikan null bila MediaMTX tidak dapat dihubungi (agar pemanggil bisa
 * membedakan "tidak ada path" dari "API mati").
 */
export async function getConfiguredPathSources(): Promise<Map<string, string> | null> {
  try {
    const res = await safeFetch(
      `${apiBase()}/v3/config/paths/list?itemsPerPage=1000`,
      { method: "GET", headers: { Accept: "application/json" } },
      SNAPSHOT_TIMEOUT_MS,
    );
    if (!res.ok) {
      await drain(res);
      return null;
    }
    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      return null;
    }
    return parseConfiguredPathSourcesPayload(payload);
  } catch {
    return null;
  }
}
