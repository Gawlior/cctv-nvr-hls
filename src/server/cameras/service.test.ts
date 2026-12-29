import { beforeAll, describe, expect, it } from "vitest";
import type { Camera } from "@prisma/client";
import { encryptSecret } from "@/lib/crypto";
import { mediaMtxPath } from "@/lib/media";
import {
  getCameraStatus,
  maskEncryptedRtsp,
  normalizeStreamType,
  toCameraAdmin,
  toCameraPublic,
  type PathSnapshot,
} from "@/server/cameras/service";

beforeAll(() => {
  process.env.CREDENTIAL_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
});

function makeCamera(overrides: Partial<Camera> = {}): Camera {
  const now = new Date("2026-01-02T03:04:05.000Z");
  return {
    id: "cam_1",
    slug: "kamera-uji",
    name: "Kamera Uji",
    description: null,
    nvrId: "nvr_1",
    channel: 1,
    streamType: "sub",
    rtspUrl: encryptSecret("rtsp://admin:secret@192.168.1.100:554/cam/realmonitor?channel=1&subtype=1"),
    latitude: -7.7956,
    longitude: 110.3695,
    category: "lalu-lintas",
    isPublic: true,
    isActive: true,
    thumbnailUrl: null,
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("camera service mappers", () => {
  it("derives status from MediaMTX snapshot", () => {
    const path = mediaMtxPath("cam_1");
    expect(getCameraStatus(path, new Map())).toBe("unknown");

    const ready: PathSnapshot = new Map([
      [path, { path, ready: true, readers: 1 }],
    ]);
    expect(getCameraStatus(path, ready)).toBe("online");

    const notReady: PathSnapshot = new Map([
      [path, { path, ready: false, readers: 0 }],
    ]);
    // sourceOnDemand idle: path ada tapi belum ditarik -> bukan offline
    expect(getCameraStatus(path, notReady)).toBe("unknown");

    const otherOnly: PathSnapshot = new Map([
      ["cam_other", { path: "cam_other", ready: true, readers: 0 }],
    ]);
    expect(getCameraStatus(path, otherOnly)).toBe("offline");
  });

  it("masks rtsp credentials and never exposes raw secrets", () => {
    const camera = makeCamera();
    const snapshot: PathSnapshot = new Map([
      [mediaMtxPath(camera.id), { path: mediaMtxPath(camera.id), ready: true, readers: 2 }],
    ]);
    const admin = toCameraAdmin({ ...camera, nvr: { name: "NVR Demo" } }, snapshot);

    expect(admin.status).toBe("online");
    expect(admin.nvrName).toBe("NVR Demo");
    expect(admin.rtspUrlMasked).toBeDefined();
    expect(admin.rtspUrlMasked).not.toContain("secret");
    expect(admin.rtspUrlMasked).not.toContain("admin");
    expect(admin.rtspUrlMasked).toContain("***:***@192.168.1.100:554");
    expect(JSON.stringify(admin)).not.toContain("secret");
    expect("nvr" in admin).toBe(false);
    expect(admin.streamType).toBe("sub");
  });

  it("returns undefined masked url for corrupted ciphertext without throwing", () => {
    expect(maskEncryptedRtsp("v1:invalid:payload:value")).toBeUndefined();
  });

  it("builds public DTO without sensitive fields", () => {
    const camera = makeCamera();
    const dto = toCameraPublic(camera, new Map());
    expect(dto.status).toBe("unknown");
    expect(Object.keys(dto)).not.toContain("rtspUrl");
    expect(Object.keys(dto)).not.toContain("nvrId");
    expect(dto.createdAt).toBe("2026-01-02T03:04:05.000Z");
  });

  it("normalizes stream type", () => {
    expect(normalizeStreamType("main")).toBe("main");
    expect(normalizeStreamType("sub")).toBe("sub");
    expect(normalizeStreamType("weird")).toBe("sub");
  });
});
