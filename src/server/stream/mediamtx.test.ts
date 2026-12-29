import { afterEach, describe, expect, it, vi } from "vitest";
import {
  countReaders,
  getCameraPathStatus,
  getPathsSnapshot,
  parseMediaMtxPathStatus,
  parsePathsSnapshotPayload,
  removeCameraPath,
  upsertCameraPath,
} from "./mediamtx";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("parseMediaMtxPathStatus", () => {
  it("parses a MediaMTX v3 item with readers array", () => {
    const parsed = parseMediaMtxPathStatus({
      name: "cam_1",
      ready: true,
      readers: [{ id: "a" }, { id: "b" }],
      tracks: ["H264", "AAC"],
      bytesReceived: 1234,
    });
    expect(parsed).toEqual({
      path: "cam_1",
      ready: true,
      readers: 2,
      tracks: ["H264", "AAC"],
      bytesReceived: 1234,
    });
  });

  it("supports alternate reader shapes and fallback names", () => {
    expect(parseMediaMtxPathStatus({ ready: false, readers: 3 }, "cam_2")).toEqual({
      path: "cam_2",
      ready: false,
      readers: 3,
    });
    expect(parseMediaMtxPathStatus({ name: "cam_3", readers: { a: {}, b: {} } })).toMatchObject({
      path: "cam_3",
      ready: false,
      readers: 2,
    });
    expect(parseMediaMtxPathStatus({ name: "cam_4", readers: { count: 5 } })?.readers).toBe(5);
  });

  it("returns null for invalid input", () => {
    expect(parseMediaMtxPathStatus(null)).toBeNull();
    expect(parseMediaMtxPathStatus("cam_1")).toBeNull();
    expect(parseMediaMtxPathStatus([])).toBeNull();
    expect(parseMediaMtxPathStatus({ ready: true })).toBeNull();
  });
});

describe("countReaders", () => {
  it("counts arrays, numbers, numeric strings and objects", () => {
    expect(countReaders([{ id: 1 }, { id: 2 }, { id: 3 }])).toBe(3);
    expect(countReaders(4)).toBe(4);
    expect(countReaders("2")).toBe(2);
    expect(countReaders({ a: {}, b: {} })).toBe(2);
    expect(countReaders({ items: [{}, {}] })).toBe(2);
    expect(countReaders(null)).toBe(0);
    expect(countReaders(undefined)).toBe(0);
  });
});

describe("parsePathsSnapshotPayload", () => {
  it("parses items[] response", () => {
    const map = parsePathsSnapshotPayload({
      itemCount: 2,
      pageCount: 1,
      items: [
        { name: "cam_1", ready: true, readers: [], tracks: ["H264"], bytesReceived: 10 },
        { name: "cam_2", ready: false, readers: [{ id: "x" }] },
      ],
    });
    expect(map.size).toBe(2);
    expect(map.get("cam_1")).toEqual({
      path: "cam_1",
      ready: true,
      readers: 0,
      tracks: ["H264"],
      bytesReceived: 10,
    });
    expect(map.get("cam_2")).toEqual({ path: "cam_2", ready: false, readers: 1 });
  });

  it("parses a map keyed by path", () => {
    const map = parsePathsSnapshotPayload({
      items: {
        cam_1: { ready: true, readers: 1 },
        cam_2: { ready: false, readers: 0 },
      },
    });
    expect([...map.keys()]).toEqual(["cam_1", "cam_2"]);
    expect(map.get("cam_1")?.ready).toBe(true);
  });

  it("parses a bare array or single path object", () => {
    expect(parsePathsSnapshotPayload([{ name: "cam_1", ready: true }]).get("cam_1")?.ready).toBe(true);
    expect(parsePathsSnapshotPayload({ name: "cam_9", ready: true }).get("cam_9")?.ready).toBe(true);
  });

  it("returns an empty map for malformed payloads", () => {
    expect(parsePathsSnapshotPayload(null).size).toBe(0);
    expect(parsePathsSnapshotPayload({ items: null }).size).toBe(0);
    expect(parsePathsSnapshotPayload("nope").size).toBe(0);
  });
});

describe("upsertCameraPath", () => {
  it("uses PATCH when the path already exists (config GET 200)", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        const path = new URL(String(url)).pathname;
        calls.push(`${method} ${path}`);
        if (path === "/v3/config/paths/get/cam_1") {
          return new Response("{}", { status: 200 });
        }
        return new Response("{}", { status: 200 });
      }),
    );

    const result = await upsertCameraPath({
      path: "cam_1",
      rtspUrl: "rtsp://admin:secret@192.168.1.10:554/stream",
    });

    expect(result).toEqual({ ok: true });
    expect(calls).toEqual([
      "GET /v3/config/paths/get/cam_1",
      "PATCH /v3/config/paths/patch/cam_1",
    ]);
  });

  it("uses add when the path does not exist (config GET 404)", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        const path = new URL(String(url)).pathname;
        calls.push(`${method} ${path}`);
        if (path === "/v3/config/paths/get/cam_1") {
          return new Response("not found", { status: 404 });
        }
        return new Response("{}", { status: 200 });
      }),
    );

    const result = await upsertCameraPath({
      path: "cam_1",
      rtspUrl: "rtsp://admin:secret@192.168.1.10:554/stream",
    });

    expect(result).toEqual({ ok: true });
    expect(calls).toEqual([
      "GET /v3/config/paths/get/cam_1",
      "POST /v3/config/paths/add/cam_1",
    ]);
  });

  it("falls back to other endpoints when a write fails", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        calls.push(`${init?.method ?? "GET"} ${new URL(String(url)).pathname}`);
        const path = new URL(String(url)).pathname;
        if (path === "/v3/config/paths/get/cam_1") {
          return new Response("server error", { status: 500 });
        }
        if (path === "/v3/config/paths/patch/cam_1") {
          return new Response("conflict", { status: 400 });
        }
        return new Response("{}", { status: 200 });
      }),
    );

    const result = await upsertCameraPath({
      path: "cam_1",
      rtspUrl: "rtsp://admin:secret@192.168.1.10:554/stream",
    });

    expect(result).toEqual({ ok: true });
    expect(calls).toEqual([
      "GET /v3/config/paths/get/cam_1",
      "PATCH /v3/config/paths/patch/cam_1",
      "POST /v3/config/paths/add/cam_1",
    ]);
  });

  it("never throws and does not leak credentials in error or warning", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("bad source rtsp://admin:supersecret@10.0.0.5/x", { status: 400 })),
    );

    const result = await upsertCameraPath({
      path: "cam_1",
      rtspUrl: "rtsp://admin:supersecret@10.0.0.5/x",
    });

    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
    expect(result.error).not.toContain("supersecret");
    expect(warn).toHaveBeenCalled();
    const logged = warn.mock.calls.flat().join(" ");
    expect(logged).not.toContain("supersecret");
  });
});

describe("removeCameraPath", () => {
  it("treats 404 as success", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("not found", { status: 404 })));
    await expect(removeCameraPath("cam_1")).resolves.toEqual({ ok: true });
  });

  it("returns ok:false instead of throwing on network errors", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    const result = await removeCameraPath("cam_1");
    expect(result.ok).toBe(false);
    expect(warn).toHaveBeenCalled();
  });
});

describe("getPathsSnapshot / getCameraPathStatus", () => {
  it("returns an empty map on network failure", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    const snapshot = await getPathsSnapshot();
    expect(snapshot.size).toBe(0);
  });

  it("fetches snapshot from /v3/paths/list?itemsPerPage=1000", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) => {
        urls.push(String(url));
        return new Response(
          JSON.stringify({ items: [{ name: "cam_1", ready: true, readers: [] }] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );
    const snapshot = await getPathsSnapshot();
    expect(urls[0]).toContain("/v3/paths/list?itemsPerPage=1000");
    expect(snapshot.get("cam_1")?.ready).toBe(true);
  });

  it("gets single path status directly and returns null for 404", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ name: "cam_1", ready: true, readers: [{}] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    const status = await getCameraPathStatus("cam_1");
    expect(status).toEqual({ path: "cam_1", ready: true, readers: 1 });

    vi.stubGlobal("fetch", vi.fn(async () => new Response("not found", { status: 404 })));
    await expect(getCameraPathStatus("cam_x")).resolves.toBeNull();
  });
});
