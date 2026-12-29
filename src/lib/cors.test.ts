import { describe, expect, it } from "vitest";
import {
  CORS_ALLOW_HEADERS,
  CORS_ALLOW_METHODS,
  CORS_MAX_AGE,
  corsHeaders,
  isOriginAllowed,
  parseAllowedOrigins,
  preflightHeaders,
} from "./cors";

const ALLOWED = parseAllowedOrigins(
  " https://cctv.saranganvision.com/ , https://admin.example.com ,, ",
);

describe("parseAllowedOrigins", () => {
  it("splits, trims, drops trailing slashes, dedupes, drops wildcard and blanks", () => {
    expect(ALLOWED).toEqual(["https://cctv.saranganvision.com", "https://admin.example.com"]);
    expect(parseAllowedOrigins(" , *, https://A.example.com/, https://a.example.com ")).toEqual([
      "https://a.example.com",
    ]);
  });

  it("returns empty list for missing/empty env", () => {
    expect(parseAllowedOrigins(undefined)).toEqual([]);
    expect(parseAllowedOrigins(null)).toEqual([]);
    expect(parseAllowedOrigins("")).toEqual([]);
    expect(parseAllowedOrigins("  ,  ")).toEqual([]);
    expect(parseAllowedOrigins("*")).toEqual([]);
  });
});

describe("isOriginAllowed", () => {
  it("matches exact allowed origins regardless of case/trailing slash", () => {
    expect(isOriginAllowed("https://cctv.saranganvision.com", ALLOWED)).toBe(true);
    expect(isOriginAllowed("HTTPS://CCTV.SARANGANVISION.COM", ALLOWED)).toBe(true);
    expect(isOriginAllowed("https://cctv.saranganvision.com/", ALLOWED)).toBe(true);
  });

  it("rejects unknown, partial, path-suffixed, scheme-different, and missing origins", () => {
    expect(isOriginAllowed("https://evil.example.com", ALLOWED)).toBe(false);
    expect(isOriginAllowed("https://cctv.saranganvision.com.evil.com", ALLOWED)).toBe(false);
    expect(isOriginAllowed("https://cctv.saranganvision.com/cctv", ALLOWED)).toBe(false);
    expect(isOriginAllowed("http://cctv.saranganvision.com", ALLOWED)).toBe(false);
    expect(isOriginAllowed("https://cctv.saranganvision.my.id", ALLOWED)).toBe(false);
    expect(isOriginAllowed("null", ALLOWED)).toBe(false);
    expect(isOriginAllowed("*", ALLOWED)).toBe(false);
    expect(isOriginAllowed(null, ALLOWED)).toBe(false);
    expect(isOriginAllowed("", ALLOWED)).toBe(false);
    expect(isOriginAllowed("https://cctv.saranganvision.com", [])).toBe(false);
  });
});

describe("corsHeaders (normal request)", () => {
  it("echoes the exact origin and sets Vary: Origin for allowed origins", () => {
    expect(corsHeaders("https://cctv.saranganvision.com", ALLOWED)).toEqual({
      Vary: "Origin",
      "Access-Control-Allow-Origin": "https://cctv.saranganvision.com",
    });
  });

  it("never returns wildcard or credentials", () => {
    const headers = corsHeaders("https://cctv.saranganvision.com", ALLOWED);
    expect(headers["Access-Control-Allow-Origin"]).not.toBe("*");
    expect(headers["Access-Control-Allow-Credentials"]).toBeUndefined();
  });

  it("omits ACAO for disallowed or missing origin but keeps Vary: Origin", () => {
    expect(corsHeaders("https://evil.example.com", ALLOWED)).toEqual({ Vary: "Origin" });
    expect(corsHeaders(null, ALLOWED)).toEqual({ Vary: "Origin" });
    expect(corsHeaders("https://cctv.saranganvision.com", [])).toEqual({ Vary: "Origin" });
  });
});

describe("preflightHeaders (OPTIONS)", () => {
  it("returns full preflight headers for allowed origin", () => {
    expect(preflightHeaders("https://cctv.saranganvision.com", ALLOWED)).toEqual({
      Vary: "Origin",
      "Access-Control-Allow-Origin": "https://cctv.saranganvision.com",
      "Access-Control-Allow-Methods": CORS_ALLOW_METHODS,
      "Access-Control-Allow-Headers": CORS_ALLOW_HEADERS,
      "Access-Control-Max-Age": CORS_MAX_AGE,
    });
    expect(CORS_ALLOW_METHODS).toBe("GET,HEAD,OPTIONS");
    expect(CORS_ALLOW_HEADERS).toBe("Content-Type, Range, Accept, Origin");
    expect(CORS_MAX_AGE).toBe("86400");
  });

  it("returns no CORS grant for disallowed or missing origin", () => {
    expect(preflightHeaders("https://evil.example.com", ALLOWED)).toEqual({ Vary: "Origin" });
    expect(preflightHeaders(null, ALLOWED)).toEqual({ Vary: "Origin" });
    expect(preflightHeaders("https://cctv.saranganvision.com", [])).toEqual({ Vary: "Origin" });
  });
});
