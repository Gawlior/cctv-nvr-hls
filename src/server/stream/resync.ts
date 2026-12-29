/**
 * Rekonsiliasi path MediaMTX dengan database.
 *
 * Path MediaMTX yang didaftarkan lewat Control API bersifat in-memory dan hilang
 * saat MediaMTX restart. Modul ini dijalankan saat startup aplikasi dan periodik
 * untuk memastikan setiap kamera aktif punya path dengan source RTSP terbaru.
 */

import { decryptSecret } from "@/lib/crypto";
import { mediaMtxPath } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import { redactCredentials } from "@/lib/rtsp";
import {
  getConfiguredPathSources,
  removeCameraPath,
  upsertCameraPath,
} from "@/server/stream/mediamtx";

export interface ResyncResult {
  ok: boolean;
  added: number;
  updated: number;
  removed: number;
  errors: number;
  reason?: string;
}

let running = false;
let lastSummary = "";

function summarize(result: ResyncResult): string {
  const base = `ok=${result.ok} added=${result.added} updated=${result.updated} removed=${result.removed} errors=${result.errors}`;
  if (!result.reason) return base;
  return `${base} reason=${redactCredentials(result.reason).slice(0, 120)}`;
}

/**
 * Bandingkan target RTSP tanpa kredensial. MediaMTX API mengganti username dan
 * password menjadi "<redacted>" saat config dibaca, sehingga perbandingan
 * string penuh selalu menganggap source berubah setiap siklus resync.
 * Perubahan kredensial ditangani oleh route CRUD (upsert langsung); resync
 * periodik cukup mendeteksi perubahan host/path/channel.
 */
export function sameRtspTarget(a: string, b: string): boolean {
  const strip = (value: string) => {
    const trimmed = value.trim();
    const at = trimmed.lastIndexOf("@");
    const withoutAuth =
      at >= 0 ? trimmed.slice(at + 1) : trimmed.replace(/^rtsp:\/\//i, "");
    return withoutAuth.replace(/\/+$/, "");
  };
  return strip(a) === strip(b);
}

function buildPathToCameraId(cameraIds: string[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const id of cameraIds) map.set(mediaMtxPath(id), id);
  return map;
}

/**
 * Sinkronkan semua kamera aktif ke MediaMTX. Tidak melempar error.
 * - Upsert path yang belum ada atau source-nya berbeda.
 * - Hapus path milik kamera yang ada di DB tapi nonaktif.
 * - Path asing (bukan milik kamera di DB) tidak disentuh.
 */
export async function resyncCameraPaths(options: { force?: boolean } = {}): Promise<ResyncResult> {
  const result: ResyncResult = { ok: false, added: 0, updated: 0, removed: 0, errors: 0 };
  if (running) {
    return { ...result, reason: "already-running" };
  }
  running = true;
  try {
    const configured = await getConfiguredPathSources();
    if (!configured) {
      result.reason = "mediamtx-unreachable";
      return result;
    }

    const cameras = await prisma.camera.findMany({
      select: { id: true, rtspUrl: true, isActive: true },
      orderBy: { id: "asc" },
    });
    const cameraPathById = buildPathToCameraId(cameras.map((camera) => camera.id));
    const cameraById = new Map(cameras.map((camera) => [camera.id, camera]));

    for (const camera of cameras) {
      if (!camera.isActive) continue;
      const path = mediaMtxPath(camera.id);
      let plaintext: string;
      try {
        plaintext = decryptSecret(camera.rtspUrl);
      } catch {
        result.errors += 1;
        console.warn(`[resync] gagal mendekripsi rtsp kamera ${camera.id}`);
        continue;
      }
      const currentSource = configured.get(path);
      const missing = currentSource === undefined;
      const sourceChanged = !missing && !sameRtspTarget(currentSource, plaintext);
      if (!missing && !sourceChanged && !options.force) continue;

      const res = await upsertCameraPath({ path, rtspUrl: plaintext, knownExists: !missing });
      if (res.ok) {
        if (missing) result.added += 1;
        else result.updated += 1;
      } else {
        result.errors += 1;
        console.warn(
          `[resync] upsert path ${path} gagal: ${redactCredentials(res.error ?? "unknown error")}`,
        );
      }
    }

    // Hapus path kamera yang ada di DB tetapi sudah nonaktif.
    for (const [path, cameraId] of cameraPathById) {
      if (cameraById.get(cameraId)?.isActive) continue;
      if (!configured.has(path)) continue;
      const res = await removeCameraPath(path);
      if (res.ok) result.removed += 1;
      else result.errors += 1;
    }

    // Bersihkan path yatim: path "cam_<id>" yang kameranya sudah dihapus dari DB.
    // Path di luar prefix cam_ (milik integrasi/eksternal) tidak disentuh.
    const knownPaths = new Set(cameraPathById.keys());
    for (const path of configured.keys()) {
      if (!path.startsWith("cam_") || knownPaths.has(path)) continue;
      const res = await removeCameraPath(path);
      if (res.ok) result.removed += 1;
      else result.errors += 1;
    }

    result.ok = result.errors === 0;
    return result;
  } catch (error) {
    result.errors += 1;
    result.reason = error instanceof Error ? error.message : "unknown-error";
    return result;
  } finally {
    running = false;
  }
}

/**
 * Jalankan resync saat startup lalu tiap `intervalMs` (default 60 detik).
 * Aman dipanggil berulang (hot reload / multiple imports) berkat guard global.
 */
export function schedulePathResync(intervalMs = 60_000): void {
  const globalStore = globalThis as unknown as {
    __cctvPathResyncStarted?: boolean;
    __cctvPathResyncTimer?: ReturnType<typeof setInterval>;
  };
  if (globalStore.__cctvPathResyncStarted) return;
  globalStore.__cctvPathResyncStarted = true;

  const logIfChanged = (result: ResyncResult) => {
    if (!result.ok || result.added > 0 || result.updated > 0 || result.removed > 0) {
      const summary = summarize(result);
      if (summary !== lastSummary) {
        lastSummary = summary;
        if (result.ok) {
          console.log(`[resync] path MediaMTX disinkronkan (${summary})`);
        } else {
          console.warn(`[resync] belum bisa sinkron (${summary})`);
        }
      }
    }
  };

  const run = () => {
    void resyncCameraPaths()
      .then(logIfChanged)
      .catch(() => undefined);
  };

  const initial = setTimeout(run, 2_500);
  if (typeof initial.unref === "function") initial.unref();
  const timer = setInterval(run, Math.max(10_000, intervalMs));
  if (typeof timer.unref === "function") timer.unref();
  globalStore.__cctvPathResyncTimer = timer;
}
