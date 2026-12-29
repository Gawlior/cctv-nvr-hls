import type { Camera, Nvr } from "@prisma/client";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { ApiError } from "@/lib/http";
import { cameraStreamLinks, mediaMtxPath } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import { buildRtspUrl, redactCredentials } from "@/lib/rtsp";
import type { CameraAdmin, CameraPublic, CameraStatus } from "@/lib/types";
import {
  getPathsSnapshot,
  removeCameraPath,
  upsertCameraPath,
  type MediaMtxPathStatus,
} from "@/server/stream/mediamtx";

export type StreamType = "main" | "sub";
export type PathSnapshot = Map<string, MediaMtxPathStatus>;

export type CameraWithNvrName = Camera & { nvr?: { name: string } | null };

export function normalizeStreamType(value: string): StreamType {
  return value === "main" ? "main" : "sub";
}

export function isPrismaErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === code
  );
}

/**
 * Ambil snapshot status path MediaMTX. Jika MediaMTX tidak dapat dihubungi,
 * kembalikan map kosong agar status kamera menjadi "unknown" tanpa menggagalkan
 * request CRUD/list.
 */
export async function safePathsSnapshot(): Promise<PathSnapshot> {
  try {
    const snapshot = await getPathsSnapshot();
    return snapshot instanceof Map ? snapshot : new Map<string, MediaMtxPathStatus>();
  } catch (error) {
    console.warn(
      "[camera] gagal mengambil status path MediaMTX:",
      sanitizeError(error),
    );
    return new Map<string, MediaMtxPathStatus>();
  }
}

/**
 * Turunan status kamera dari snapshot MediaMTX:
 * - snapshot kosong (MediaMTX tak terjangkau) => unknown
 * - path tidak terdaftar di MediaMTX => offline (perlu resync)
 * - path ada & ready => online (sedang ada penonton/penarikan aktif)
 * - path ada tapi belum ready => unknown (umumnya sourceOnDemand sedang idle,
 *   bukan berarti kamera/NVR mati; status akan menjadi online saat ditonton)
 */
export function getCameraStatus(path: string, snapshot: PathSnapshot): CameraStatus {
  if (snapshot.size === 0) return "unknown";
  const entry = snapshot.get(path);
  if (!entry) return "offline";
  return entry.ready ? "online" : "unknown";
}

/** Mask RTSP terenkripsi untuk ditampilkan ke client. Tidak pernah mengembalikan kredensial asli. */
export function maskEncryptedRtsp(encrypted: string): string | undefined {
  try {
    return redactCredentials(decryptSecret(encrypted));
  } catch {
    console.warn("[camera] gagal mendekripsi rtspUrl kamera untuk ditampilkan");
    return undefined;
  }
}

function decryptNvrPassword(nvr: Pick<Nvr, "password">): string {
  try {
    return decryptSecret(nvr.password);
  } catch {
    throw new ApiError(
      "Kredensial NVR tidak dapat dibaca. Periksa konfigurasi CREDENTIAL_ENCRYPTION_KEY.",
      500,
      "INTERNAL_ERROR",
    );
  }
}

/** Bangun RTSP plaintext dari konfigurasi NVR (password NVR didekripsi). */
export function buildRtspFromNvr(
  nvr: Pick<Nvr, "brand" | "host" | "port" | "username" | "password">,
  channel: number,
  streamType: string,
): string {
  const password = decryptNvrPassword(nvr);
  return buildRtspUrl({
    brand: nvr.brand,
    host: nvr.host,
    port: nvr.port,
    username: nvr.username,
    password,
    channel,
    streamType: normalizeStreamType(streamType),
  });
}

export function toCameraPublic(camera: Camera, snapshot: PathSnapshot): CameraPublic {
  return {
    id: camera.id,
    slug: camera.slug,
    name: camera.name,
    description: camera.description,
    latitude: camera.latitude,
    longitude: camera.longitude,
    category: camera.category,
    isPublic: camera.isPublic,
    isActive: camera.isActive,
    thumbnailUrl: camera.thumbnailUrl,
    sortOrder: camera.sortOrder,
    status: getCameraStatus(mediaMtxPath(camera.id), snapshot),
    createdAt: camera.createdAt.toISOString(),
    updatedAt: camera.updatedAt.toISOString(),
  };
}

export function toCameraPublicDetail(camera: Camera, snapshot: PathSnapshot): CameraPublic {
  return {
    ...toCameraPublic(camera, snapshot),
    stream: cameraStreamLinks(camera.id),
  };
}

export function toCameraAdmin(camera: CameraWithNvrName, snapshot: PathSnapshot): CameraAdmin {
  return {
    ...toCameraPublic(camera, snapshot),
    nvrId: camera.nvrId,
    ...(camera.nvr ? { nvrName: camera.nvr.name } : {}),
    channel: camera.channel,
    streamType: normalizeStreamType(camera.streamType),
    rtspUrlMasked: maskEncryptedRtsp(camera.rtspUrl),
    status: getCameraStatus(mediaMtxPath(camera.id), snapshot),
  };
}

function sanitizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return redactCredentials(message);
}

/**
 * Sinkronkan path MediaMTX untuk kamera aktif. Best-effort: kegagalan hanya
 * dicatat ke console.warn, tidak pernah menggagalkan request CRUD (ADR-06).
 */
export async function syncCameraPathBestEffort(cameraId: string, rtspUrl: string): Promise<void> {
  const path = mediaMtxPath(cameraId);
  try {
    const result = await upsertCameraPath({ path, rtspUrl });
    if (!result.ok) {
      console.warn(
        `[camera] sinkronisasi path "${path}" ke MediaMTX gagal: ${redactCredentials(result.error ?? "unknown error")}`,
      );
    }
  } catch (error) {
    console.warn(
      `[camera] sinkronisasi path "${path}" ke MediaMTX gagal: ${sanitizeError(error)}`,
    );
  }
}

export interface NvrCameraLink {
  id: string;
  channel: number;
  streamType: string;
  isActive: boolean;
}

/**
 * Setelah field koneksi NVR berubah, bangun ulang `rtspUrl` semua kamera NVR
 * dari kredensial NVR terbaru lalu simpan terenkripsi. Untuk kamera aktif,
 * sinkronkan path MediaMTX dengan RTSP plaintext baru.
 *
 * Best-effort per kamera: kegagalan build/update/sync ditangkap, dicatat tanpa
 * kredensial, dan tidak pernah menggagalkan request update NVR.
 */
export async function rebuildNvrCamerasRtspBestEffort(
  nvr: Pick<Nvr, "brand" | "host" | "port" | "username" | "password">,
  cameras: NvrCameraLink[],
): Promise<void> {
  for (const camera of cameras) {
    try {
      const plaintextRtsp = buildRtspFromNvr(nvr, camera.channel, camera.streamType);
      const encryptedRtsp = encryptSecret(plaintextRtsp);

      await prisma.camera.update({
        where: { id: camera.id },
        data: { rtspUrl: encryptedRtsp },
      });

      if (camera.isActive) {
        await syncCameraPathBestEffort(camera.id, plaintextRtsp);
      }
    } catch (error) {
      console.warn(
        `[nvr] gagal membangun ulang RTSP kamera ${camera.id}: ${sanitizeError(error)}`,
      );
    }
  }
}

/** Hapus path MediaMTX untuk kamera. Best-effort, tidak pernah melempar. */
export async function removeCameraPathBestEffort(cameraId: string): Promise<void> {
  const path = mediaMtxPath(cameraId);
  try {
    const result = await removeCameraPath(path);
    if (!result.ok) {
      console.warn(
        `[camera] penghapusan path "${path}" dari MediaMTX gagal: ${redactCredentials(result.error ?? "unknown error")}`,
      );
    }
  } catch (error) {
    console.warn(
      `[camera] penghapusan path "${path}" dari MediaMTX gagal: ${sanitizeError(error)}`,
    );
  }
}
