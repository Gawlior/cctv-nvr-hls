import { describe, expect, it } from "vitest";
import { isPublicHostname, resolvePlaybackMode } from "./playback-mode";

describe("isPublicHostname", () => {
  it("returns false for localhost and loopback", () => {
    expect(isPublicHostname("localhost")).toBe(false);
    expect(isPublicHostname("127.0.0.1")).toBe(false);
    expect(isPublicHostname("[::1]")).toBe(false);
    expect(isPublicHostname("")).toBe(false);
    expect(isPublicHostname(undefined)).toBe(false);
  });

  it("returns false for private/LAN addresses", () => {
    expect(isPublicHostname("192.168.2.88")).toBe(false);
    expect(isPublicHostname("10.0.0.5")).toBe(false);
    expect(isPublicHostname("172.16.1.1")).toBe(false);
    expect(isPublicHostname("172.31.255.1")).toBe(false);
    expect(isPublicHostname("169.254.1.1")).toBe(false);
    expect(isPublicHostname("nvr-kantor")).toBe(false);
    expect(isPublicHostname("cam.local")).toBe(false);
  });

  it("returns true for public IPs and domains", () => {
    expect(isPublicHostname("8.8.8.8")).toBe(true);
    expect(isPublicHostname("cctv.example.go.id")).toBe(true);
    expect(isPublicHostname("random-name.trycloudflare.com")).toBe(true);
  });
});

describe("resolvePlaybackMode", () => {
  it("keeps explicit modes", () => {
    expect(resolvePlaybackMode("webrtc", "localhost")).toBe("webrtc");
    expect(resolvePlaybackMode("hls", "localhost")).toBe("hls");
    expect(resolvePlaybackMode("hls", "public.example.com")).toBe("hls");
  });

  it("uses HLS automatically on public hostnames", () => {
    expect(resolvePlaybackMode("auto", "random.trycloudflare.com")).toBe("hls");
    expect(resolvePlaybackMode("auto", "cctv.example.go.id")).toBe("hls");
  });

  it("keeps auto (WebRTC first) on local/LAN hostnames", () => {
    expect(resolvePlaybackMode("auto", "localhost")).toBe("auto");
    expect(resolvePlaybackMode("auto", "192.168.2.88")).toBe("auto");
    expect(resolvePlaybackMode("auto", undefined)).toBe("auto");
  });
});
