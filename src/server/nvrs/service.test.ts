import net from "node:net";
import { describe, expect, it } from "vitest";
import type { Nvr } from "@prisma/client";
import {
  isNvrConnectionChanged,
  normalizeTcpHost,
  probeTcp,
  stripEmptyPassword,
  toNvrAdmin,
} from "@/server/nvrs/service";

function makeNvr(): Nvr {
  const now = new Date("2026-01-02T03:04:05.000Z");
  return {
    id: "nvr_1",
    name: "NVR Demo",
    host: "192.168.1.100",
    port: 554,
    username: "admin",
    password: "v1:encrypted:secret:value",
    brand: "dahua",
    createdAt: now,
    updatedAt: now,
  };
}

describe("nvr service", () => {
  it("maps NVR to safe admin DTO without password", () => {
    const dto = toNvrAdmin(makeNvr(), 3);
    expect(dto.rtspBaseMasked).toBe("rtsp://admin:***@192.168.1.100:554");
    expect(dto.cameraCount).toBe(3);
    expect("password" in dto).toBe(false);
    expect(JSON.stringify(dto)).not.toContain("encrypted");
  });

  it("strips empty password on update", () => {
    expect(stripEmptyPassword({ name: "N", password: "" })).toEqual({ name: "N" });
    expect(stripEmptyPassword({ name: "N", password: null })).toEqual({ name: "N" });
    expect(stripEmptyPassword({ name: "N", password: "newpass" })).toEqual({
      name: "N",
      password: "newpass",
    });
    expect(stripEmptyPassword("not-an-object")).toBe("not-an-object");
    expect(stripEmptyPassword(null)).toBeNull();
  });

  it("detects NVR connection field changes", () => {
    const existing = {
      host: "192.168.1.100",
      port: 554,
      username: "admin",
      brand: "dahua",
    };

    // Tidak ada field koneksi berubah / hanya nama.
    expect(isNvrConnectionChanged(existing, {})).toBe(false);
    expect(
      isNvrConnectionChanged(existing, {
        host: "192.168.1.100",
        port: 554,
        username: "admin",
        brand: "dahua",
      }),
    ).toBe(false);
    // Password kosong tidak dianggap berubah.
    expect(isNvrConnectionChanged(existing, { password: "" })).toBe(false);
    expect(isNvrConnectionChanged(existing, { password: undefined })).toBe(false);

    // Masing-masing field koneksi berubah.
    expect(isNvrConnectionChanged(existing, { host: "10.0.0.5" })).toBe(true);
    expect(isNvrConnectionChanged(existing, { port: 8554 })).toBe(true);
    expect(isNvrConnectionChanged(existing, { username: "operator" })).toBe(true);
    expect(isNvrConnectionChanged(existing, { brand: "hikvision" })).toBe(true);
    expect(isNvrConnectionChanged(existing, { password: "rahasiaBaru" })).toBe(true);
  });

  it("normalizes hosts for TCP probing", () => {
    expect(normalizeTcpHost("rtsp://admin:pass@10.0.0.5:554/live")).toBe("10.0.0.5:554");
    expect(normalizeTcpHost(" 192.168.1.10 ")).toBe("192.168.1.10");
    expect(normalizeTcpHost("[::1]")).toBe("::1");
  });

  it("probes a reachable TCP port and reports latency", async () => {
    const server = net.createServer();
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const address = server.address();
    if (!address || typeof address === "string") {
      server.close();
      throw new Error("Gagal mendapatkan port server uji");
    }

    try {
      const result = await probeTcp("127.0.0.1", address.port, 1000);
      expect(result.reachable).toBe(true);
      expect(result.latencyMs).not.toBeNull();
      expect(result.latencyMs ?? -1).toBeGreaterThanOrEqual(0);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("reports unreachable for invalid host", async () => {
    const result = await probeTcp("   ", 554, 200);
    expect(result.reachable).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it("reports unreachable for a closed port without throwing", async () => {
    const server = net.createServer();
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const address = server.address();
    if (!address || typeof address === "string") {
      server.close();
      throw new Error("Gagal mendapatkan port server uji");
    }
    const port = address.port;
    await new Promise<void>((resolve) => server.close(() => resolve()));

    const result = await probeTcp("127.0.0.1", port, 500);
    expect(result.reachable).toBe(false);
    expect(result.latencyMs).toBeNull();
    expect(result.error).toBeTruthy();
  });
});
