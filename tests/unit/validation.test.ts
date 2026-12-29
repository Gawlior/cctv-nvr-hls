import { describe, expect, it } from "vitest";
import {
  auditQuerySchema,
  cameraInputSchema,
  loginSchema,
  nvrInputSchema,
  publicCameraQuerySchema,
  userCreateSchema,
} from "@/lib/validation";

describe("validation schemas", () => {
  it("accepts a valid login payload and rejects invalid email", () => {
    expect(loginSchema.safeParse({ email: "admin@example.com", password: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "not-email", password: "x" }).success).toBe(false);
  });

  it("applies camera defaults", () => {
    const parsed = cameraInputSchema.parse({ name: "Simpang", nvrId: "nvr1", channel: "3" });
    expect(parsed.channel).toBe(3);
    expect(parsed.streamType).toBe("sub");
    expect(parsed.isPublic).toBe(true);
    expect(parsed.isActive).toBe(true);
  });

  it("rejects out-of-range coordinates", () => {
    expect(
      cameraInputSchema.safeParse({ name: "Kamera X", nvrId: "n", channel: 1, latitude: 100 }).success,
    ).toBe(false);
    expect(
      cameraInputSchema.safeParse({
        name: "Kamera X",
        nvrId: "n",
        channel: 1,
        latitude: -7.7,
        longitude: 110.3,
      }).success,
    ).toBe(true);
  });

  it("validates NVR input with coerced port", () => {
    const parsed = nvrInputSchema.parse({
      name: "NVR 1",
      host: "10.0.0.2",
      port: "554",
      username: "admin",
      password: "secret",
    });
    expect(parsed.port).toBe(554);
    expect(parsed.brand).toBe("generic");
  });

  it("rejects loopback and metadata hosts for NVR", () => {
    expect(
      nvrInputSchema.safeParse({
        name: "NVR 1",
        host: "127.0.0.1",
        username: "admin",
        password: "secret",
      }).success,
    ).toBe(false);
    expect(
      nvrTestSchemaSafe("169.254.169.254"),
    ).toBe(false);
    expect(
      nvrTestSchemaSafe("192.168.1.10"),
    ).toBe(true);
  });

  it("rejects non-rtsp manual camera overrides", () => {
    expect(
      cameraInputSchema.safeParse({
        name: "Kamera X",
        nvrId: "n",
        channel: 1,
        rtspUrl: "http://192.168.1.10/live",
      }).success,
    ).toBe(false);
    expect(
      cameraInputSchema.safeParse({
        name: "Kamera X",
        nvrId: "n",
        channel: 1,
        rtspUrl: "rtsp://admin:pass@192.168.1.10:554/live",
      }).success,
    ).toBe(true);
  });

  function nvrTestSchemaSafe(host: string): boolean {
    return nvrInputSchema.safeParse({ name: "NVR 1", host, username: "admin", password: "x" })
      .success;
  }

  it("requires password minimum 8 chars on user creation", () => {
    expect(
      userCreateSchema.safeParse({ email: "op@example.com", password: "short" }).success,
    ).toBe(false);
    expect(
      userCreateSchema.safeParse({ email: "op@example.com", password: "longenough" }).success,
    ).toBe(true);
  });

  it("applies pagination defaults", () => {
    expect(publicCameraQuerySchema.parse({}).pageSize).toBe(50);
    expect(auditQuerySchema.parse({}).pageSize).toBe(20);
  });
});

describe("camera slug validation", () => {
  const base = { name: "Kamera Uji", nvrId: "nvr_1", channel: 1 };

  it("accepts lowercase slug format and trims empty to null", () => {
    expect(cameraInputSchema.parse({ ...base, slug: "s4-pasar-sayur" }).slug).toBe(
      "s4-pasar-sayur",
    );
    expect(cameraInputSchema.parse({ ...base, slug: "  " }).slug).toBeNull();
    expect(cameraInputSchema.parse(base).slug).toBeUndefined();
  });

  it("rejects invalid slug format", () => {
    for (const slug of ["S4-Pasar", "a", "-abc", "abc_", "ab cd", "a".repeat(50)]) {
      expect(cameraInputSchema.safeParse({ ...base, slug }).success).toBe(false);
    }
  });
});
