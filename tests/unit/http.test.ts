import { afterEach, describe, expect, it, vi } from "vitest";
import { getClientIp } from "@/lib/http";

function requestWith(headers: Record<string, string>): Request {
  return new Request("http://localhost/api/test", { headers });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getClientIp", () => {
  it("prefers the proxy-overwritten x-real-ip header", () => {
    const req = requestWith({
      "x-real-ip": "203.0.113.9",
      "x-forwarded-for": "1.2.3.4",
    });
    expect(getClientIp(req)).toBe("203.0.113.9");
  });

  it("ignores spoofed x-forwarded-for by default", () => {
    vi.stubEnv("TRUST_PROXY", "false");
    const req = requestWith({ "x-forwarded-for": "1.2.3.4" });
    expect(getClientIp(req)).toBe("unknown");
  });

  it("uses rightmost trusted hop when TRUST_PROXY=true", () => {
    vi.stubEnv("TRUST_PROXY", "true");
    const req = requestWith({ "x-forwarded-for": "1.2.3.4, 198.51.100.7" });
    expect(getClientIp(req)).toBe("198.51.100.7");
  });

  it("rejects malformed IP header values", () => {
    const req = requestWith({ "x-real-ip": "not an ip; DROP TABLE" });
    expect(getClientIp(req)).toBe("unknown");
  });
});
