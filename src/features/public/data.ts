import { getJson } from "@/lib/api-client";
import type { CameraPublic, Paginated } from "@/lib/types";

type CameraListResponse = Paginated<CameraPublic> | CameraPublic[];

/** Ambil daftar kamera publik dari API dan normalisasi ke array. */
export async function fetchPublicCameras(): Promise<CameraPublic[]> {
  const res = await getJson<CameraListResponse>("/api/public/cameras?pageSize=100");
  const items = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
  return [...items].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

export async function fetchPublicCamera(id: string): Promise<CameraPublic> {
  return getJson<CameraPublic>(`/api/public/cameras/${encodeURIComponent(id)}`);
}

export function countByStatus(cameras: CameraPublic[]) {
  let online = 0;
  let offline = 0;
  let unknown = 0;
  for (const c of cameras) {
    if (c.status === "online") online += 1;
    else if (c.status === "offline") offline += 1;
    else unknown += 1;
  }
  return { total: cameras.length, online, offline, unknown };
}
