import { describe, expect, it } from "vitest";
import {
  assertSafeRtspUrl,
  buildRtspUrl,
  maskRtspUrl,
  normalizeNvrHost,
  redactCredentials,
} from "@/lib/rtsp";

const base = {
  host: "192.168.1.100",
  port: 554,
  username: "admin",
  password: "p@ss word",
  channel: 2,
};

describe("buildRtspUrl", () => {
  it("builds Dahua sub stream URL", () => {
    expect(buildRtspUrl({ ...base, brand: "dahua", streamType: "sub" })).toBe(
      "rtsp://admin:p%40ss%20word@192.168.1.100:554/cam/realmonitor?channel=2&subtype=1",
    );
  });

  it("builds Dahua main stream URL", () => {
    expect(buildRtspUrl({ ...base, brand: "dahua", streamType: "main" })).toContain("subtype=0");
  });

  it("builds Hikvision URLs", () => {
    expect(buildRtspUrl({ ...base, brand: "hikvision", streamType: "main" })).toContain(
      "/Streaming/channels/201",
    );
    expect(buildRtspUrl({ ...base, brand: "hikvision", streamType: "sub" })).toContain(
      "/Streaming/channels/202",
    );
  });

  it("builds Hanwha URLs with 0-based channel and profile", () => {
    expect(buildRtspUrl({ ...base, brand: "hanwha", channel: 1, streamType: "main" })).toContain(
      "/LiveChannel/0-1/media.smp/profile=1",
    );
    expect(buildRtspUrl({ ...base, brand: "hanwha", channel: 1, streamType: "sub" })).toContain(
      "/LiveChannel/0-1/media.smp/profile=2",
    );
  });

  it("builds generic URL and strips rtsp:// prefix from host", () => {
    expect(
      buildRtspUrl({ ...base, brand: "generic", host: "rtsp://10.0.0.5/", channel: 1, streamType: "sub" }),
    ).toBe("rtsp://admin:p%40ss%20word@10.0.0.5:554/ch1/sub");
  });
});

describe("host & URL safety", () => {
  it("accepts normal NVR hosts and strips rtsp:// prefix", () => {
    expect(normalizeNvrHost("192.168.1.10")).toBe("192.168.1.10");
    expect(normalizeNvrHost("rtsp://10.0.0.5/")).toBe("10.0.0.5");
    expect(normalizeNvrHost("nvr.kantor.local")).toBe("nvr.kantor.local");
  });

  it("rejects loopback, link-local, metadata, and embedded ports", () => {
    expect(() => normalizeNvrHost("127.0.0.1")).toThrow();
    expect(() => normalizeNvrHost("localhost")).toThrow();
    expect(() => normalizeNvrHost("169.254.169.254")).toThrow();
    expect(() => normalizeNvrHost("192.168.1.10:554")).toThrow();
    expect(() => normalizeNvrHost("rtsp://user:pass@192.168.1.10/live")).toThrow();
    expect(() => normalizeNvrHost("2130706433")).toThrow(); // decimal 127.0.0.1
    expect(() => normalizeNvrHost("0x7f000001")).toThrow();
    expect(() => normalizeNvrHost("::1")).toThrow();
  });

  it("allows private NVR ranges (needed for real cameras)", () => {
    expect(normalizeNvrHost("10.20.30.40")).toBe("10.20.30.40");
    expect(normalizeNvrHost("172.16.0.8")).toBe("172.16.0.8");
  });

  it("rejects non-rtsp schemes for manual overrides", () => {
    expect(() => assertSafeRtspUrl("http://192.168.1.10/live")).toThrow();
    expect(() => assertSafeRtspUrl("rtsp+http://192.168.1.10/live")).toThrow();
    expect(() => assertSafeRtspUrl("rtsp://127.0.0.1/live")).toThrow();
    expect(() => assertSafeRtspUrl("rtsp://admin:pass@10.0.0.5:554/cam")).not.toThrow();
  });
});

describe("masking helpers", () => {
  it("masks credentials in an RTSP URL", () => {
    const masked = maskRtspUrl("rtsp://admin:secret@10.0.0.1:554/live");
    expect(masked).toBe("rtsp://***:***@10.0.0.1:554/live");
  });

  it("redacts any URL scheme", () => {
    expect(redactCredentials("rtsp://u:p@h:554/x")).toBe("rtsp://***:***@h:554/x");
    expect(redactCredentials("http://u:p@h/x")).toBe("http://***:***@h/x");
  });
});
