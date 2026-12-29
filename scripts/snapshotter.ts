/**
 * Snapshotter thumbnail Portal CCTV Publik.
 *
 * Membaca kamera aktif dari database (Prisma), mendekripsi `rtspUrl`
 * (AES-256-GCM via src/lib/crypto), lalu mengambil 1 frame JPEG dengan ffmpeg
 * dan menyimpannya secara atomik ke:
 *
 *     <SNAPSHOT_DIR>/<cameraId>.jpg
 *
 * Jalankan:
 *   npx tsx scripts/snapshotter.ts
 *
 * Environment:
 *   DATABASE_URL                  (wajib) koneksi SQLite, mis. file:./prisma/dev.db
 *   CREDENTIAL_ENCRYPTION_KEY     (wajib jika rtspUrl terenkripsi)
 *   SNAPSHOT_DIR                  default "./snapshots"
 *   SNAPSHOT_INTERVAL_SECONDS     default 45
 *   SNAPSHOT_CONCURRENCY          default 3   (jumlah ffmpeg paralel maksimum)
 *   SNAPSHOT_WIDTH                default 480 (tinggi dihitung otomatis, -2)
 *   FFMPEG_PATH                   default "ffmpeg" (opsional, path binary)
 *
 * Catatan:
 *   - ffmpeg di-spawn TANPA shell; URL RTSP tidak pernah ditulis ke log.
 *   - Timeout per capture 20 detik; ffmpeg di-kill (SIGTERM lalu SIGKILL).
 *   - File sementara ditulis di direktori yang sama lalu di-rename atomik.
 *   - Bila ffmpeg tidak ada: log error sekali, loop TIDAK crash dan tetap
 *     mencoba lagi pada interval berikutnya (mis. setelah ffmpeg dipasang).
 *   - SIGTERM/SIGINT: hentikan loop, kill ffmpeg yang berjalan, lalu keluar.
 *   - Semua log berupa satu baris JSON (stdout untuk info/warn, stderr error).
 */

import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { decryptSecret } from "../src/lib/crypto";
import { redactCredentials } from "../src/lib/rtsp";

// ---------------------------------------------------------------------------
// Muat .env lokal (native) tanpa menimpa environment yang sudah di-set.
// Di Docker, variabel datang dari env_file/environment compose.
// ---------------------------------------------------------------------------
(function loadDotEnv(): void {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!existsSync(envPath)) return;
  const processWithLoader = process as NodeJS.Process & {
    loadEnvFile?: (filePath?: string) => void;
  };
  if (typeof processWithLoader.loadEnvFile !== "function") return;
  try {
    processWithLoader.loadEnvFile(envPath);
  } catch {
    // .env tidak terbaca / rusak: lanjutkan dengan env yang ada.
  }
})();

// ---------------------------------------------------------------------------
// Konstanta
// ---------------------------------------------------------------------------
const FFMPEG_TIMEOUT_MS = 20_000;
const FFMPEG_KILL_GRACE_MS = 1_500;
const MAX_STDERR_CHARS = 2_000;
const RENAME_ATTEMPTS = 3;
const SHUTDOWN_GRACE_MS = 5_000;
const STAGGER_MAX_MS = 1_000;
const STAGGER_MIN_MS = 100;
const REFRESH_MIN_MS = 5_000;
const REFRESH_MAX_MS = 30_000;
const SAFE_CAMERA_ID = /^[A-Za-z0-9_-]+$/;

// ---------------------------------------------------------------------------
// Log JSON (aman dari kredensial)
// ---------------------------------------------------------------------------
type LogLevel = "info" | "warn" | "error";

function toSafeText(value: unknown, max = 500): string {
  let raw: string;
  if (value instanceof Error) raw = value.message;
  else if (typeof value === "string") raw = value;
  else raw = String(value);
  const clean = redactCredentials(raw).replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 3)}...` : clean;
}

function log(level: LogLevel, event: string, fields: Record<string, unknown> = {}): void {
  const safeFields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    safeFields[key] = typeof value === "string" ? redactCredentials(value).slice(0, 1_000) : value;
  }
  const record = {
    ts: new Date().toISOString(),
    level,
    service: "snapshotter",
    event,
    ...safeFields,
  };
  let line: string;
  try {
    line = JSON.stringify(record);
  } catch {
    line = JSON.stringify({ ts: record.ts, level, service: "snapshotter", event });
  }
  const stream = level === "error" ? process.stderr : process.stdout;
  stream.write(`${line}\n`);
}

// ---------------------------------------------------------------------------
// Konfigurasi
// ---------------------------------------------------------------------------
interface SnapshotterConfig {
  snapshotDir: string;
  intervalMs: number;
  concurrency: number;
  width: number;
}

function readPositiveNumberEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    log("warn", "invalid_env_value", { name, value: toSafeText(raw, 80), fallback });
    return fallback;
  }
  return value;
}

function loadConfig(): SnapshotterConfig {
  const intervalSeconds = Math.min(86_400, Math.max(1, readPositiveNumberEnv("SNAPSHOT_INTERVAL_SECONDS", 45)));
  const concurrency = Math.min(64, Math.max(1, Math.trunc(readPositiveNumberEnv("SNAPSHOT_CONCURRENCY", 3))));
  const rawWidth = Math.min(3_840, Math.max(16, Math.trunc(readPositiveNumberEnv("SNAPSHOT_WIDTH", 480))));
  const width = rawWidth - (rawWidth % 2);
  return {
    snapshotDir: path.resolve(process.env.SNAPSHOT_DIR || "./snapshots"),
    intervalMs: Math.round(intervalSeconds * 1_000),
    concurrency,
    width,
  };
}

const CONFIG = loadConfig();
const FFMPEG_BIN = (process.env.FFMPEG_PATH || "ffmpeg").trim() || "ffmpeg";

// ---------------------------------------------------------------------------
// Util async
// ---------------------------------------------------------------------------
function sleep(ms: number, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

interface SemaphoreWaiter {
  signal: AbortSignal;
  onAbort: () => void;
  resolve: (release: (() => void) | null) => void;
}

/** Semaphore dengan antrean yang bisa dibatalkan lewat AbortSignal. */
class Semaphore {
  private available: number;
  private readonly waiters: SemaphoreWaiter[] = [];

  constructor(permits: number) {
    this.available = Math.max(1, permits);
  }

  acquire(signal: AbortSignal): Promise<(() => void) | null> {
    if (signal.aborted) return Promise.resolve(null);
    if (this.available > 0) {
      this.available -= 1;
      return Promise.resolve(this.makeRelease());
    }
    return new Promise((resolve) => {
      const waiter: SemaphoreWaiter = {
        signal,
        resolve,
        onAbort: () => {
          const index = this.waiters.indexOf(waiter);
          if (index !== -1) this.waiters.splice(index, 1);
          resolve(null);
        },
      };
      signal.addEventListener("abort", waiter.onAbort, { once: true });
      this.waiters.push(waiter);
    });
  }

  private makeRelease(): () => void {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      while (this.waiters.length > 0) {
        const waiter = this.waiters.shift() as SemaphoreWaiter;
        waiter.signal.removeEventListener("abort", waiter.onAbort);
        if (waiter.signal.aborted) {
          waiter.resolve(null);
          continue;
        }
        waiter.resolve(this.makeRelease());
        return;
      }
      this.available += 1;
    };
  }
}

// ---------------------------------------------------------------------------
// State runtime
// ---------------------------------------------------------------------------
interface ActiveCamera {
  id: string;
  rtspUrl: string;
}

interface CameraTask {
  camera: ActiveCamera;
  controller: AbortController;
  done: Promise<void>;
}

const prisma = new PrismaClient();
const semaphore = new Semaphore(CONFIG.concurrency);
const cameraTasks = new Map<string, CameraTask>();
const activeChildren = new Set<ChildProcess>();

let shuttingDown = false;
let refreshing = false;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let ffmpegMissingLogged = false;

// ---------------------------------------------------------------------------
// Helper file & proses
// ---------------------------------------------------------------------------
function isSafeCameraId(id: string): boolean {
  return SAFE_CAMERA_ID.test(id);
}

function killChild(child: ChildProcess): void {
  if (child.exitCode !== null || child.signalCode !== null) return;
  try {
    child.kill("SIGTERM");
  } catch {
    // proses mungkin sudah selesai
  }
  const escalate = setTimeout(() => {
    if (child.exitCode === null && child.signalCode === null) {
      try {
        child.kill("SIGKILL");
      } catch {
        // abaikan
      }
    }
  }, FFMPEG_KILL_GRACE_MS);
  if (typeof escalate.unref === "function") escalate.unref();
}

async function safeRemove(filePath: string): Promise<void> {
  try {
    await rm(filePath, { force: true });
  } catch {
    // abaikan kegagalan cleanup file sementara
  }
}

async function renameWithRetry(from: string, to: string): Promise<void> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= RENAME_ATTEMPTS; attempt += 1) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      lastError = error;
      if (attempt < RENAME_ATTEMPTS) await sleep(100 * attempt);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("rename gagal");
}

function handleSpawnFailure(error: unknown, cameraId: string, startedAt: number): void {
  const err = error as NodeJS.ErrnoException | null;
  const durationMs = Date.now() - startedAt;
  if (err && err.code === "ENOENT") {
    if (!ffmpegMissingLogged) {
      ffmpegMissingLogged = true;
      log("error", "ffmpeg_missing", {
        cameraId,
        ffmpeg: FFMPEG_BIN,
        durationMs,
        error:
          "Binary ffmpeg tidak ditemukan. Snapshot dilewati; snapshotter tetap berjalan dan mencoba lagi pada interval berikutnya.",
        hint: "Install ffmpeg (Windows: winget install --id Gyan.FFmpeg -e; Alpine: apk add ffmpeg) atau set FFMPEG_PATH.",
      });
    }
    return;
  }
  log("error", "ffmpeg_spawn_failed", {
    cameraId,
    code: err?.code ?? null,
    error: toSafeText(error),
    durationMs,
  });
}

// ---------------------------------------------------------------------------
// Capture satu kamera
// ---------------------------------------------------------------------------
interface CaptureOutcome {
  ok: boolean;
  code: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  aborted: boolean;
  spawnError: NodeJS.ErrnoException | null;
  stderr: string;
}

async function captureCamera(camera: ActiveCamera, signal: AbortSignal): Promise<void> {
  const startedAt = Date.now();
  const cameraId = camera.id;

  if (!isSafeCameraId(cameraId)) {
    log("warn", "invalid_camera_id", { cameraId: toSafeText(cameraId, 80) });
    return;
  }
  if (shuttingDown || signal.aborted) return;

  let rtspUrl: string;
  try {
    rtspUrl = decryptSecret(camera.rtspUrl).trim();
  } catch (error) {
    log("error", "rtsp_decrypt_failed", { cameraId, error: toSafeText(error), durationMs: Date.now() - startedAt });
    return;
  }
  if (!rtspUrl) {
    log("warn", "rtsp_url_empty", { cameraId });
    return;
  }

  const finalPath = path.join(CONFIG.snapshotDir, `${cameraId}.jpg`);
  const tmpName = `.${cameraId}.${process.pid}.${Date.now()}.${randomBytes(4).toString("hex")}.tmp.jpg`;
  const tmpPath = path.join(CONFIG.snapshotDir, tmpName);

  // Urutan argumen sesuai kontrak snapshotter; spawn TANPA shell.
  const args = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-nostdin",
    "-rtsp_transport",
    "tcp",
    "-y",
    "-i",
    rtspUrl,
    "-frames:v",
    "1",
    "-vf",
    `scale=${CONFIG.width}:-2`,
    "-q:v",
    "5",
    "-f",
    "image2",
    tmpPath,
  ];

  let child: ChildProcess;
  try {
    child = spawn(FFMPEG_BIN, args, {
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"],
    });
  } catch (error) {
    handleSpawnFailure(error, cameraId, startedAt);
    return;
  }

  activeChildren.add(child);

  let stderr = "";
  child.stderr?.setEncoding("utf8");
  child.stderr?.on("data", (chunk: string) => {
    stderr = `${stderr}${chunk}`.slice(-MAX_STDERR_CHARS);
  });

  let timedOut = false;
  let aborted = false;
  let spawnError: NodeJS.ErrnoException | null = null;

  const outcome = await new Promise<CaptureOutcome>((resolve) => {
    let settled = false;
    let timeoutTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = (partial: { ok: boolean; code: number | null; signal: NodeJS.Signals | null }) => {
      if (settled) return;
      settled = true;
      if (timeoutTimer) clearTimeout(timeoutTimer);
      signal.removeEventListener("abort", onAbort);
      activeChildren.delete(child);
      resolve({
        ...partial,
        timedOut,
        aborted,
        spawnError,
        stderr,
      });
    };

    const onAbort = () => {
      aborted = true;
      killChild(child);
    };

    timeoutTimer = setTimeout(() => {
      timedOut = true;
      killChild(child);
    }, FFMPEG_TIMEOUT_MS);

    signal.addEventListener("abort", onAbort, { once: true });

    child.once("error", (error: NodeJS.ErrnoException) => {
      spawnError = error;
      finish({ ok: false, code: null, signal: null });
    });

    child.once("close", (code, closeSignal) => {
      const exitSignal = (closeSignal as NodeJS.Signals | null) ?? null;
      finish({
        ok: code === 0 && exitSignal === null && spawnError === null,
        code,
        signal: exitSignal,
      });
    });
  });

  let renamed = false;
  try {
    if (outcome.spawnError) {
      handleSpawnFailure(outcome.spawnError, cameraId, startedAt);
      return;
    }

    if (outcome.aborted || signal.aborted) {
      log("info", "capture_aborted", { cameraId, durationMs: Date.now() - startedAt });
      return;
    }

    if (outcome.timedOut) {
      log("warn", "capture_timeout", {
        cameraId,
        timeoutMs: FFMPEG_TIMEOUT_MS,
        durationMs: Date.now() - startedAt,
      });
      return;
    }

    if (!outcome.ok) {
      log("warn", "capture_failed", {
        cameraId,
        code: outcome.code,
        signal: outcome.signal,
        durationMs: Date.now() - startedAt,
        stderr: toSafeText(outcome.stderr, 400),
      });
      return;
    }

    const info = await stat(tmpPath).catch(() => null);
    if (!info || !info.isFile() || info.size <= 0) {
      log("warn", "capture_empty_output", { cameraId, durationMs: Date.now() - startedAt });
      return;
    }

    await renameWithRetry(tmpPath, finalPath);
    renamed = true;

    if (ffmpegMissingLogged) {
      ffmpegMissingLogged = false;
      log("info", "ffmpeg_available", { ffmpeg: FFMPEG_BIN });
    }

    log("info", "snapshot_saved", {
      cameraId,
      bytes: info.size,
      width: CONFIG.width,
      durationMs: Date.now() - startedAt,
      file: path.basename(finalPath),
    });
  } catch (error) {
    log("error", "snapshot_write_failed", {
      cameraId,
      error: toSafeText(error),
      durationMs: Date.now() - startedAt,
    });
  } finally {
    if (!renamed) await safeRemove(tmpPath);
  }
}

// ---------------------------------------------------------------------------
// Loop per kamera + refresh daftar kamera dari DB
// ---------------------------------------------------------------------------
function staggerStepMs(totalCameras: number): number {
  const share = Math.floor(CONFIG.intervalMs / Math.max(1, totalCameras * 2));
  return Math.min(STAGGER_MAX_MS, Math.max(STAGGER_MIN_MS, share));
}

function refreshIntervalMs(): number {
  return Math.min(REFRESH_MAX_MS, Math.max(REFRESH_MIN_MS, Math.floor(CONFIG.intervalMs / 2)));
}

function runCameraLoop(task: CameraTask, initialDelayMs: number): Promise<void> {
  return (async () => {
    const { signal } = task.controller;
    try {
      if (initialDelayMs > 0) {
        const waited = await sleep(initialDelayMs, signal);
        if (!waited) return;
      }

      while (!signal.aborted) {
        const startedAt = Date.now();
        const release = await semaphore.acquire(signal);
        if (!release) return;
        try {
          if (signal.aborted || shuttingDown) return;
          await captureCamera(task.camera, signal);
        } finally {
          release();
        }

        const elapsed = Date.now() - startedAt;
        const waitMs = Math.max(250, CONFIG.intervalMs - elapsed);
        const keepGoing = await sleep(waitMs, signal);
        if (!keepGoing) return;
      }
    } catch (error) {
      if (!signal.aborted) {
        log("error", "camera_loop_failed", {
          cameraId: task.camera.id,
          error: toSafeText(error),
        });
      }
    }
  })();
}

function startCameraTask(camera: ActiveCamera, initialDelayMs: number): CameraTask {
  const controller = new AbortController();
  const task: CameraTask = { camera, controller, done: Promise.resolve() };
  const loop = runCameraLoop(task, initialDelayMs);
  task.done = loop.finally(() => {
    // Bila loop berhenti tak terduga (bukan karena abort), izinkan refresh
    // berikutnya menjadwalkan ulang kamera ini.
    if (cameraTasks.get(camera.id) === task && !controller.signal.aborted) {
      cameraTasks.delete(camera.id);
      log("warn", "camera_loop_stopped", { cameraId: camera.id });
    }
  });
  return task;
}

async function refreshCameras(): Promise<void> {
  if (refreshing || shuttingDown) return;
  refreshing = true;
  try {
    const rows = await prisma.camera.findMany({
      where: { isActive: true },
      select: { id: true, rtspUrl: true },
      orderBy: { id: "asc" },
    });
    if (shuttingDown) return;

    const activeIds = new Set<string>();
    const newCameras: ActiveCamera[] = [];

    for (const row of rows) {
      if (!isSafeCameraId(row.id)) {
        log("warn", "invalid_camera_id_skipped", { cameraId: toSafeText(row.id, 80) });
        continue;
      }
      activeIds.add(row.id);
      const existing = cameraTasks.get(row.id);
      if (existing) {
        // Perbarui data kamera (mis. rtspUrl berubah) untuk capture berikutnya.
        existing.camera = { id: row.id, rtspUrl: row.rtspUrl };
      } else {
        newCameras.push({ id: row.id, rtspUrl: row.rtspUrl });
      }
    }

    for (const [cameraId, task] of cameraTasks) {
      if (!activeIds.has(cameraId)) {
        task.controller.abort();
        cameraTasks.delete(cameraId);
        log("info", "camera_removed", { cameraId });
      }
    }

    const step = staggerStepMs(activeIds.size);
    newCameras.forEach((camera, index) => {
      const task = startCameraTask(camera, index * step);
      cameraTasks.set(camera.id, task);
    });

    if (newCameras.length > 0) {
      log("info", "cameras_scheduled", {
        totalActive: activeIds.size,
        added: newCameras.length,
        staggerMs: step,
        intervalSeconds: CONFIG.intervalMs / 1_000,
        concurrency: CONFIG.concurrency,
      });
    }
  } catch (error) {
    // DB sementara tidak tersedia: pertahankan task yang ada, coba lagi nanti.
    log("error", "camera_refresh_failed", {
      error: toSafeText(error),
      retryInMs: refreshIntervalMs(),
    });
  } finally {
    refreshing = false;
  }
}

function scheduleRefresh(): void {
  if (shuttingDown) return;
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    void refreshCameras().finally(() => {
      scheduleRefresh();
    });
  }, refreshIntervalMs());
}

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------
async function shutdown(reason: string, exitCode = 0): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  log("info", "shutdown_started", { reason });

  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }

  const tasks = Array.from(cameraTasks.values());
  cameraTasks.clear();
  for (const task of tasks) task.controller.abort();

  const loops = tasks.map((task) => task.done.catch(() => undefined));
  if (loops.length > 0) {
    await Promise.race([Promise.all(loops), sleep(SHUTDOWN_GRACE_MS)]);
  }

  for (const child of activeChildren) {
    try {
      child.kill("SIGKILL");
    } catch {
      // abaikan
    }
  }
  activeChildren.clear();

  try {
    await prisma.$disconnect();
  } catch {
    // abaikan
  }

  log("info", "shutdown_complete", { reason, exitCode });
  process.exit(exitCode);
}

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("unhandledRejection", (reason) => {
  log("error", "unhandled_rejection", { error: toSafeText(reason) });
});
process.on("uncaughtException", (error) => {
  log("error", "uncaught_exception", { error: toSafeText(error) });
  void shutdown("uncaughtException", 1);
});

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main(): Promise<void> {
  await mkdir(CONFIG.snapshotDir, { recursive: true });
  log("info", "snapshotter_started", {
    snapshotDir: CONFIG.snapshotDir,
    intervalSeconds: CONFIG.intervalMs / 1_000,
    concurrency: CONFIG.concurrency,
    width: CONFIG.width,
    ffmpeg: FFMPEG_BIN,
    refreshIntervalMs: refreshIntervalMs(),
  });

  await refreshCameras();
  scheduleRefresh();
}

main().catch((error) => {
  log("error", "snapshotter_fatal", { error: toSafeText(error) });
  process.exitCode = 1;
  void prisma
    .$disconnect()
    .catch(() => undefined)
    .finally(() => process.exit(1));
});
