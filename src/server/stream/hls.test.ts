import { describe, expect, it } from "vitest";
import {
  buildHlsUpstreamPath,
  isValidHlsSegments,
  rewritePlaylist,
  safeHlsQuery,
} from "./hls";

const CAMERA_ID = "clx123abc";
const CAMERA_PATH = `cam_${CAMERA_ID}`;
const BASE = `/api/public/stream/${CAMERA_ID}/hls`;

function lines(...values: string[]) {
  return values.join("\n");
}

describe("rewritePlaylist", () => {
  it("rewrites relative segment and playlist URIs", () => {
    const input = lines(
      "#EXTM3U",
      "#EXT-X-VERSION:3",
      "#EXT-X-STREAM-INF:BANDWIDTH=1280000",
      "video1_stream.m3u8",
      "#EXTINF:2.0,",
      "segment0.mp4",
      "",
    );
    expect(rewritePlaylist(input, CAMERA_ID, CAMERA_PATH)).toBe(
      lines(
        "#EXTM3U",
        "#EXT-X-VERSION:3",
        "#EXT-X-STREAM-INF:BANDWIDTH=1280000",
        `${BASE}/video1_stream.m3u8`,
        "#EXTINF:2.0,",
        `${BASE}/segment0.mp4`,
        "",
      ),
    );
  });

  it("rewrites nested relative URIs", () => {
    const input = lines("#EXTM3U", "#EXTINF:1.0,", "video/seg.m4s");
    expect(rewritePlaylist(input, CAMERA_ID, CAMERA_PATH)).toBe(
      lines("#EXTM3U", "#EXTINF:1.0,", `${BASE}/video/seg.m4s`),
    );
  });

  it("strips leading slash and cameraPath prefix from root-relative URIs", () => {
    const input = lines("#EXTM3U", `/${CAMERA_PATH}/video/seg0.m4s`, `/${CAMERA_PATH}/index.m3u8`);
    expect(rewritePlaylist(input, CAMERA_ID, CAMERA_PATH)).toBe(
      lines("#EXTM3U", `${BASE}/video/seg0.m4s`, `${BASE}/index.m3u8`),
    );
  });

  it("keeps root-relative path when cameraPath prefix is absent", () => {
    const input = lines("#EXTM3U", "/other/seg0.mp4");
    expect(rewritePlaylist(input, CAMERA_ID, CAMERA_PATH)).toBe(
      lines("#EXTM3U", `${BASE}/other/seg0.mp4`),
    );
  });

  it("rewrites absolute http(s) URIs using the pathname after cameraPath", () => {
    const input = lines(
      "#EXTM3U",
      `http://127.0.0.1:8888/${CAMERA_PATH}/video/seg0.m4s`,
      `https://cctv.example.com/${CAMERA_PATH}/seg1.mp4?token=abc&x=1`,
    );
    expect(rewritePlaylist(input, CAMERA_ID, CAMERA_PATH)).toBe(
      lines(
        "#EXTM3U",
        `${BASE}/video/seg0.m4s`,
        `${BASE}/seg1.mp4?token=abc&x=1`,
      ),
    );
  });

  it("preserves query strings on relative URIs", () => {
    const input = lines("#EXTM3U", "segment0.mp4?session=abc&part=1");
    expect(rewritePlaylist(input, CAMERA_ID, CAMERA_PATH)).toBe(
      lines("#EXTM3U", `${BASE}/segment0.mp4?session=abc&part=1`),
    );
  });

  it("rewrites URI attributes inside HLS tags (fMP4/audio/key)", () => {
    const input = lines(
      "#EXTM3U",
      "",
      "#EXT-X-MAP:URI=\"init.mp4\"",
      "#EXT-X-MEDIA:TYPE=AUDIO,URI=\"audio/index.m3u8\"",
      "#EXT-X-KEY:METHOD=AES-128,URI=\"key.key\"",
      "  # indented comment",
      "#EXT-X-ENDLIST",
    );
    expect(rewritePlaylist(input, CAMERA_ID, CAMERA_PATH)).toBe(
      lines(
        "#EXTM3U",
        "",
        `#EXT-X-MAP:URI="${BASE}/init.mp4"`,
        `#EXT-X-MEDIA:TYPE=AUDIO,URI="${BASE}/audio/index.m3u8"`,
        `#EXT-X-KEY:METHOD=AES-128,URI="${BASE}/key.key"`,
        "  # indented comment",
        "#EXT-X-ENDLIST",
      ),
    );
  });

  it("rewrites LL-HLS RENDITION-REPORT and PART URIs", () => {
    const input = lines(
      "#EXTM3U",
      "#EXT-X-PART:DURATION=0.5,URI=\"part1.m4s?session=abc&_HLS_msn=1&_HLS_part=0\",INDEPENDENT=YES",
      "#EXT-X-PRELOAD-HINT:TYPE=PART,URI=\"part2.m4s?session=abc&_HLS_msn=1&_HLS_part=1\"",
      "#EXT-X-RENDITION-REPORT:URI=\"video/index.m3u8?session=abc&_HLS_msn=1&_HLS_part=0\",LAST-MSN=1,LAST-PART=0",
      "https://127.0.0.1:8888/index.m3u8?session=abc&_HLS_msn=1&_HLS_part=0",
    );
    expect(rewritePlaylist(input, CAMERA_ID, CAMERA_PATH)).toBe(
      lines(
        "#EXTM3U",
        `#EXT-X-PART:DURATION=0.5,URI="${BASE}/part1.m4s?session=abc&_HLS_msn=1&_HLS_part=0",INDEPENDENT=YES`,
        `#EXT-X-PRELOAD-HINT:TYPE=PART,URI="${BASE}/part2.m4s?session=abc&_HLS_msn=1&_HLS_part=1"`,
        `#EXT-X-RENDITION-REPORT:URI="${BASE}/video/index.m3u8?session=abc&_HLS_msn=1&_HLS_part=0",LAST-MSN=1,LAST-PART=0`,
        `${BASE}/index.m3u8?session=abc&_HLS_msn=1&_HLS_part=0`,
      ),
    );
  });

  it("handles CRLF input", () => {
    const input = "#EXTM3U\r\nsegment0.mp4\r\n";
    expect(rewritePlaylist(input, CAMERA_ID, CAMERA_PATH)).toBe(
      `#EXTM3U\n${BASE}/segment0.mp4\n`,
    );
  });

  it("encodes cameraId in the proxy prefix", () => {
    const input = "segment0.mp4";
    expect(rewritePlaylist(input, "cam 1", "cam_cam 1")).toBe(
      "/api/public/stream/cam%201/hls/segment0.mp4",
    );
  });
});

describe("safeHlsQuery", () => {
  it("forwards a valid session parameter", () => {
    expect(safeHlsQuery(new URLSearchParams("session=abc-123_XYZ.1"))).toBe(
      "?session=abc-123_XYZ.1",
    );
  });

  it("drops empty, invalid, or unrelated parameters", () => {
    expect(safeHlsQuery(new URLSearchParams(""))).toBe("");
    expect(safeHlsQuery(new URLSearchParams("session="))).toBe("");
    expect(safeHlsQuery(new URLSearchParams("session=bad%20value&foo=bar"))).toBe("");
    expect(safeHlsQuery(new URLSearchParams("token=abc"))).toBe("");
    expect(safeHlsQuery(new URLSearchParams(`session=${"a".repeat(129)}`))).toBe("");
  });

  it("forwards all LL-HLS parameters in deterministic order", () => {
    expect(
      safeHlsQuery(
        new URLSearchParams("_HLS_skip=YES&_HLS_part=2&_HLS_msn=10&session=abc123"),
      ),
    ).toBe("?session=abc123&_HLS_msn=10&_HLS_part=2&_HLS_skip=YES");
    expect(safeHlsQuery(new URLSearchParams("_HLS_msn=0&_HLS_part=0&_HLS_skip=v2"))).toBe(
      "?_HLS_msn=0&_HLS_part=0&_HLS_skip=v2",
    );
    expect(safeHlsQuery(new URLSearchParams("_HLS_skip=NO"))).toBe("?_HLS_skip=NO");
  });

  it("drops injected or malformed LL-HLS values", () => {
    expect(
      safeHlsQuery(
        new URLSearchParams(
          "session=ok&_HLS_msn=-1&_HLS_part=1.5&_HLS_skip=maybe&foo=bar&url=http://evil",
        ),
      ),
    ).toBe("?session=ok");
    expect(safeHlsQuery(new URLSearchParams("_HLS_msn=abc&_HLS_part=x&_HLS_skip=yes"))).toBe("");
    expect(safeHlsQuery(new URLSearchParams("_HLS_msn=1%0d%0aX-Inject:1"))).toBe("");
    expect(safeHlsQuery(new URLSearchParams(`_HLS_msn=${"9".repeat(11)}`))).toBe("");
  });
});

describe("isValidHlsSegments", () => {
  it("accepts empty and nested safe paths", () => {
    expect(isValidHlsSegments([])).toBe(true);
    expect(isValidHlsSegments(["index.m3u8"])).toBe(true);
    expect(isValidHlsSegments(["video", "seg-0.m4s"])).toBe(true);
  });

  it("rejects traversal and unsafe segments", () => {
    expect(isValidHlsSegments([".."])).toBe(false);
    expect(isValidHlsSegments(["video", "..", "secret"])).toBe(false);
    expect(isValidHlsSegments(["."])).toBe(false);
    expect(isValidHlsSegments(["video\\seg.m4s"])).toBe(false);
    expect(isValidHlsSegments(["video/seg.m4s"])).toBe(false);
    expect(isValidHlsSegments(["/index.m3u8"])).toBe(false);
    expect(isValidHlsSegments(["%2e%2e"])).toBe(false);
    expect(isValidHlsSegments([""])).toBe(false);
  });
});

describe("buildHlsUpstreamPath", () => {
  it("maps empty path to index.m3u8", () => {
    expect(buildHlsUpstreamPath([])).toBe("index.m3u8");
  });

  it("joins and encodes segments", () => {
    expect(buildHlsUpstreamPath(["video", "seg 1.m4s"])).toBe("video/seg%201.m4s");
  });
});
