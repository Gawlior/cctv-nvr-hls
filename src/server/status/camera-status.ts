import { decryptSecret } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { redactCredentials, type StreamType } from "@/lib/rtsp";
import { probeRtsp, type RtspProbeInput } from "@/server/nvrs/rtsp-probe";
import { buildRtspFromNvr } from "@/server/cameras/service";

export type CameraStatusValue = "online" | "offline" | "unknown";

export interface PublicStatusItem {
  status: CameraStatusValue;
  lastCheckedAt?: number;
  lastError?: string;
}

export interface StatusSnapshot {
  ts: number | null;
  running: boolean;
  items: Record<string, PublicStatusItem>;
}

export interface PublicStatusSnapshot {
  ts: number | null;
  stale: boolean;
  items: Record<string, CameraStatusValue>;
}

export interface StatusCamera {
  id: string;
  slug?: string | null;
  name?: string;
  channel: number;
  streamType: string;
  isActive: boolean;
  isPublic: boolean;
  rtspUrl: string;
  nvr: {
    host: string;
    port: number;
    username: string;
    password: string;
    brand: string;
  };
}

export interface ProbeOutcome {
  ok: boolean;
  error?: string;
}

export type StatusProber = (camera: StatusCamera) => Promise<ProbeOutcome>;

export interface StatusTrackerOptions {
  listCameras: () => Promise<StatusCamera[]>;
  prober: StatusProber;
  now?: () => number;
  timeoutMs?: number;
  delayMs?: number;
  staleAfterMs?: number;
}

export interface StatusTracker {
  runCycle: (proberOverride?: StatusProber) => Promise<void>;
  getSnapshot: () => StatusSnapshot;
  getPublicSnapshot: () => PublicStatusSnapshot;
}

const DEFAULT_TIMEOUT_MS = 3000;
const DEFAULT_DELAY_MS = 100;
const DEFAULT_STALE_AFTER_MS = 45000;
export const STATUS_CYCLE_INTERVAL_MS = 18000;

export function sanitizeStatusError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const clean = redactCredentials(message).replace(/\s+/g, " ").trim();
  return (clean || "Kamera tidak merespons").slice(0, 160);
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Timeout saat menghubungi kamera")), timeoutMs);
    timer.unref?.();
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  }) as Promise<T>;
}

export function createStatusTracker(options: StatusTrackerOptions): StatusTracker {
  const now = options.now ?? (() => Date.now());
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const delayMs = options.delayMs ?? DEFAULT_DELAY_MS;
  const staleAfterMs = options.staleAfterMs ?? DEFAULT_STALE_AFTER_MS;

  const state: StatusSnapshot = { ts: null, running: false, items: {} };
  const slugById = new Map<string, string>();
  let inFlight: Promise<void> | null = null;

  function snapshot(): StatusSnapshot {
    const items: Record<string, PublicStatusItem> = {};
    for (const [id, item] of Object.entries(state.items)) items[id] = { ...item };
    return { ts: state.ts, running: state.running, items };
  }

  function publicSnapshot(): PublicStatusSnapshot {
    const items: Record<string, CameraStatusValue> = {};
    for (const [id, item] of Object.entries(state.items)) {
      items[id] = item.status;
      // URL publik boleh memakai slug; sertakan alias agar polling PHP/Next cocok.
      const slug = slugById.get(id);
      if (slug) items[slug] = item.status;
    }
    const ts = state.ts;
    const stale = ts === null || now() - ts > staleAfterMs;
    return { ts, stale, items };
  }

  async function executeCycle(prober: StatusProber): Promise<void> {
    let cameras: StatusCamera[];
    try {
      const listed = await options.listCameras();
      const unique = new Map<string, StatusCamera>();
      for (const camera of listed) {
        if (camera.isActive && camera.isPublic) unique.set(camera.id, camera);
      }
      cameras = Array.from(unique.values());
    } catch (error) {
      console.warn("[status] gagal memuat daftar kamera:", sanitizeStatusError(error));
      return;
    }

    const activeIds = new Set(cameras.map((camera) => camera.id));
    for (const id of Object.keys(state.items)) {
      if (!activeIds.has(id)) {
        delete state.items[id];
        slugById.delete(id);
      }
    }
    for (const camera of cameras) {
      if (!state.items[camera.id]) state.items[camera.id] = { status: "unknown" };
      if (camera.slug) slugById.set(camera.id, camera.slug);
      else slugById.delete(camera.id);
    }

    for (let index = 0; index < cameras.length; index += 1) {
      const camera = cameras[index];
      try {
        const outcome = await withTimeout(
          Promise.resolve().then(() => prober(camera)),
          timeoutMs,
        );
        if (outcome.ok) {
          state.items[camera.id] = { status: "online", lastCheckedAt: now() };
        } else {
          state.items[camera.id] = {
            status: "offline",
            lastCheckedAt: now(),
            lastError: sanitizeStatusError(outcome.error ?? "Kamera tidak merespons"),
          };
        }
      } catch (error) {
        state.items[camera.id] = {
          status: "offline",
          lastCheckedAt: now(),
          lastError: sanitizeStatusError(error),
        };
      }
      if (index < cameras.length - 1) await sleep(delayMs);
    }

    state.ts = now();
  }

  function runCycle(proberOverride?: StatusProber): Promise<void> {
    if (inFlight) return inFlight;
    const prober = proberOverride ?? options.prober;
    state.running = true;
    inFlight = executeCycle(prober).finally(() => {
      state.running = false;
      inFlight = null;
    });
    return inFlight;
  }

  return { runCycle, getSnapshot: snapshot, getPublicSnapshot: publicSnapshot };
}

function safeDecryptSecret(value: string): string {
  try {
    return decryptSecret(value);
  } catch {
    return "";
  }
}

function normalizeStreamType(value: string): StreamType {
  return value === "main" ? "main" : "sub";
}

/**
 * Susun input probe RTSP dari URL kamera (terenkripsi) atau konfigurasi NVR.
 * Path URL tetap dibangun probeRtsp dari brand/channel/streamType.
 */
export function resolveProbeInput(camera: StatusCamera, timeoutMs = DEFAULT_TIMEOUT_MS): RtspProbeInput {
  const nvr = camera.nvr;
  const streamType = normalizeStreamType(camera.streamType);
  let host = nvr.host;
  let port = nvr.port;
  let username = nvr.username;
  let password = safeDecryptSecret(nvr.password);

  let rawUrl = camera.rtspUrl ? safeDecryptSecret(camera.rtspUrl) : "";
  if (!rawUrl) {
    try {
      rawUrl = buildRtspFromNvr(nvr, camera.channel, streamType);
    } catch {
      rawUrl = "";
    }
  }

  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.hostname) host = parsed.hostname.replace(/^\[|\]$/g, "");
      if (parsed.port) port = Number(parsed.port);
      if (parsed.username) username = decodeURIComponent(parsed.username);
      if (parsed.password) password = decodeURIComponent(parsed.password);
    } catch {
      // Jatuh ke field NVR.
    }
  }

  return {
    host,
    port,
    brand: nvr.brand,
    username,
    password,
    channel: camera.channel,
    streamType,
    timeoutMs,
  };
}

async function loadActivePublicCameras(): Promise<StatusCamera[]> {
  return prisma.camera.findMany({
    where: { isActive: true, isPublic: true },
    select: {
      id: true,
      slug: true,
      name: true,
      channel: true,
      streamType: true,
      isActive: true,
      isPublic: true,
      rtspUrl: true,
      nvr: {
        select: {
          host: true,
          port: true,
          username: true,
          password: true,
          brand: true,
        },
      },
    },
  });
}

async function probeCamera(camera: StatusCamera): Promise<ProbeOutcome> {
  try {
    const result = await probeRtsp(resolveProbeInput(camera, DEFAULT_TIMEOUT_MS));
    if (result.statusCode === 200) return { ok: true };
    return {
      ok: false,
      error: result.error ?? `RTSP membalas ${result.statusCode ?? "tanpa respons"}`,
    };
  } catch (error) {
    return { ok: false, error: sanitizeStatusError(error) };
  }
}

const globalForStatus = globalThis as unknown as {
  __cctvStatusTracker?: StatusTracker;
  __cctvStatusLoopStarted?: boolean;
};

function getTracker(): StatusTracker {
  if (!globalForStatus.__cctvStatusTracker) {
    globalForStatus.__cctvStatusTracker = createStatusTracker({
      listCameras: loadActivePublicCameras,
      prober: probeCamera,
    });
  }
  return globalForStatus.__cctvStatusTracker;
}

export function ensureStatusWorker(): void {
  const tracker = getTracker();
  if (globalForStatus.__cctvStatusLoopStarted) return;
  globalForStatus.__cctvStatusLoopStarted = true;

  const loop = async () => {
    try {
      await tracker.runCycle();
    } catch (error) {
      console.warn("[status] siklus prober gagal:", sanitizeStatusError(error));
    }
    const timer = setTimeout(() => {
      void loop();
    }, STATUS_CYCLE_INTERVAL_MS);
    timer.unref?.();
  };

  const initial = setTimeout(() => {
    void loop();
  }, 0);
  initial.unref?.();
}

export async function runStatusCycle(prober?: StatusProber): Promise<void> {
  const tracker = getTracker();
  await tracker.runCycle(prober);
}

export function getStatusSnapshot(): PublicStatusSnapshot {
  const tracker = globalForStatus.__cctvStatusTracker;
  if (!tracker) return { ts: null, stale: true, items: {} };
  return tracker.getPublicSnapshot();
}
