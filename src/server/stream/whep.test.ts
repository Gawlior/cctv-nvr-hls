import { describe, expect, it } from "vitest";
import {
  buildWhepProxyLocation,
  extractWhepSession,
  isSdpContentType,
  isValidWhepSession,
} from "./whep";

describe("extractWhepSession", () => {
  it("extracts session from absolute and relative Location headers", () => {
    expect(extractWhepSession("http://127.0.0.1:8889/cam_abc/whep/sess123")).toBe("sess123");
    expect(extractWhepSession("/cam_abc/whep/sess123")).toBe("sess123");
    expect(extractWhepSession("cam_abc/whep/sess123")).toBe("sess123");
    expect(extractWhepSession("/cam_abc/whep/sess123/")).toBe("sess123");
    expect(extractWhepSession("/cam_abc/whep/sess123?x=1#frag")).toBe("sess123");
  });

  it("rejects missing or unsafe session values", () => {
    expect(extractWhepSession(null)).toBeNull();
    expect(extractWhepSession("")).toBeNull();
    expect(extractWhepSession("/")).toBeNull();
    expect(extractWhepSession("/cam_abc/whep/..")).toBeNull();
    expect(extractWhepSession("/cam_abc/whep/bad%20session")).toBeNull();
    expect(extractWhepSession("/cam_abc/whep/bad%2Fslash")).toBeNull();
  });
});

describe("isValidWhepSession", () => {
  it("accepts safe ids and rejects invalid ones", () => {
    expect(isValidWhepSession("abc-123_x.y")).toBe(true);
    expect(isValidWhepSession("")).toBe(false);
    expect(isValidWhepSession("..")).toBe(false);
    expect(isValidWhepSession("a/b")).toBe(false);
    expect(isValidWhepSession("a b")).toBe(false);
    expect(isValidWhepSession("a".repeat(257))).toBe(false);
  });
});

describe("isSdpContentType", () => {
  it("accepts application/sdp with optional parameters", () => {
    expect(isSdpContentType("application/sdp")).toBe(true);
    expect(isSdpContentType("Application/SDP; charset=utf-8")).toBe(true);
    expect(isSdpContentType("application/json")).toBe(false);
    expect(isSdpContentType(null)).toBe(false);
  });
});

describe("buildWhepProxyLocation", () => {
  it("builds relative proxy Location with encoded values", () => {
    expect(buildWhepProxyLocation("cam1", "sess-1")).toBe(
      "/api/public/stream/cam1/whep?session=sess-1",
    );
  });
});
