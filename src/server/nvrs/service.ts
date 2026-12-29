import net from "node:net";
import type { Nvr } from "@prisma/client";
import type { NvrAdmin } from "@/lib/types";

/** Bentuk DTO NVR aman (tanpa password terenkripsi). */
export function toNvrAdmin(nvr: Nvr, cameraCount: number): NvrAdmin {
  return {
    id: nvr.id,
    name: nvr.name,
    host: nvr.host,
    port: nvr.port,
    username: nvr.username,
    brand: nvr.brand,
    cameraCount,
    rtspBaseMasked: `rtsp://${encodeURIComponent(nvr.username)}:***@${nvr.host}:${nvr.port}`,
    createdAt: nvr.createdAt.toISOString(),
    updatedAt: nvr.updatedAt.toISOString(),
  };
}

/**
 * Pada update, password kosong ("") atau null berarti tidak diubah.
 * Hilangkan key tersebut sebelum validasi zod agar tidak gagal min(1).
 */
export function stripEmptyPassword(body: unknown): unknown {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return body;
  const record: Record<string, unknown> = { ...(body as Record<string, unknown>) };
  if (record.password === "" || record.password === null) {
    delete record.password;
  }
  return record;
}

export interface NvrConnectionFields {
  host: string;
  port: number;
  username: string;
  brand: string;
}

export interface NvrConnectionUpdate {
  host?: string;
  port?: number;
  username?: string;
  brand?: string;
  /** Password plaintext dari input update; kosong/undefined berarti tidak diubah. */
  password?: string;
}

/**
 * Apakah update NVR mengubah field koneksi (host/port/username/brand atau
 * password non-empty)? Perubahan `name` saja tidak dianggap perubahan koneksi.
 * Password non-empty selalu dianggap berubah karena nilai lama tersimpan
 * terenkripsi (tidak dibandingkan plaintext).
 */
export function isNvrConnectionChanged(
  existing: NvrConnectionFields,
  input: NvrConnectionUpdate,
): boolean {
  if (input.host !== undefined && input.host !== existing.host) return true;
  if (input.port !== undefined && input.port !== existing.port) return true;
  if (input.username !== undefined && input.username !== existing.username) return true;
  if (input.brand !== undefined && input.brand !== existing.brand) return true;
  if (input.password !== undefined && input.password !== "") return true;
  return false;
}

/** Normalisasi host untuk TCP connect: buang skema rtsp://, kredensial, path, dan bracket IPv6. */
export function normalizeTcpHost(host: string): string {
  let value = host.trim().replace(/^rtsp?:\/\//i, "");
  value = value.split("/")[0] ?? value;
  const atIndex = value.lastIndexOf("@");
  if (atIndex >= 0) value = value.slice(atIndex + 1);
  return value.replace(/^\[|\]$/g, "");
}

export interface TcpProbeResult {
  reachable: boolean;
  latencyMs: number | null;
  error?: string;
}

/** Cek TCP reachability host:port dengan timeout (default 3 detik) dan ukur latency. */
export function probeTcp(host: string, port: number, timeoutMs = 3000): Promise<TcpProbeResult> {
  const targetHost = normalizeTcpHost(host);
  if (!targetHost) {
    return Promise.resolve({ reachable: false, latencyMs: null, error: "Host tidak valid" });
  }

  return new Promise((resolve) => {
    const startedAt = Date.now();
    let settled = false;
    const socket = new net.Socket();

    const finish = (result: TcpProbeResult) => {
      if (settled) return;
      settled = true;
      socket.removeAllListeners();
      socket.destroy();
      resolve(result);
    };

    socket.setTimeout(timeoutMs);
    socket.once("connect", () => {
      finish({ reachable: true, latencyMs: Date.now() - startedAt });
    });
    socket.once("timeout", () => {
      finish({
        reachable: false,
        latencyMs: null,
        error: `Koneksi ke ${targetHost}:${port} timeout setelah ${timeoutMs} ms`,
      });
    });
    socket.once("error", (error: Error) => {
      finish({
        reachable: false,
        latencyMs: null,
        error: error.message || "Tidak dapat terhubung ke host",
      });
    });

    socket.connect({ host: targetHost, port });
  });
}
