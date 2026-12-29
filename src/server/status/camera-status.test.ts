import { describe, expect, it, vi } from "vitest";
import {
  createStatusTracker,
  sanitizeStatusError,
  type ProbeOutcome,
  type StatusCamera,
  type StatusProber,
} from "@/server/status/camera-status";

function makeCamera(id: string, overrides: Partial<StatusCamera> = {}): StatusCamera {
  return {
    id,
    name: `Cam ${id}`,
    channel: 1,
    streamType: "sub",
    isActive: true,
    isPublic: true,
    rtspUrl: "v1:fake",
    nvr: {
      host: "192.0.2.10",
      port: 554,
      username: "admin",
      password: "v1:fake",
      brand: "dahua",
    },
    ...overrides,
  };
}

describe("camera status tracker", () => {
  it("marks cameras unknown before first completed check", async () => {
    let release: (value: ProbeOutcome) => void = () => {};
    const prober: StatusProber = () =>
      new Promise<ProbeOutcome>((resolve) => {
        release = resolve;
      });
    const tracker = createStatusTracker({
      listCameras: async () => [makeCamera("a")],
      prober,
      delayMs: 0,
      timeoutMs: 500,
    });

    expect(tracker.getPublicSnapshot()).toEqual({ ts: null, stale: true, items: {} });

    const cycle = tracker.runCycle();
    await vi.waitFor(() => {
      expect(tracker.getPublicSnapshot().items.a).toBe("unknown");
    });
    expect(tracker.getPublicSnapshot().stale).toBe(true);
    expect(tracker.getSnapshot().running).toBe(true);

    release({ ok: true });
    await cycle;
    expect(tracker.getPublicSnapshot().items.a).toBe("online");
    expect(tracker.getSnapshot().running).toBe(false);
  });

  it("maps success to online and failure/timeout to offline without credentials", async () => {
    const prober: StatusProber = async (camera) => {
      if (camera.id === "ok") return { ok: true };
      if (camera.id === "fail") {
        return { ok: false, error: "401 rtsp://admin:secret@192.0.2.10:554/cam" };
      }
      return new Promise<ProbeOutcome>(() => {});
    };
    const tracker = createStatusTracker({
      listCameras: async () => [makeCamera("ok"), makeCamera("fail"), makeCamera("hang")],
      prober,
      delayMs: 0,
      timeoutMs: 20,
    });

    await tracker.runCycle();
    const snapshot = tracker.getSnapshot();
    expect(snapshot.running).toBe(false);
    expect(snapshot.ts).not.toBeNull();
    expect(snapshot.items.ok.status).toBe("online");
    expect(snapshot.items.fail.status).toBe("offline");
    expect(snapshot.items.fail.lastError).toContain("***:***@");
    expect(snapshot.items.fail.lastError).not.toContain("secret");
    expect(snapshot.items.hang.status).toBe("offline");
    expect(snapshot.items.hang.lastError).toBeTruthy();
    expect(snapshot.items.hang.lastCheckedAt).toBeTypeOf("number");

    const publicSnapshot = tracker.getPublicSnapshot();
    expect(publicSnapshot).toEqual({
      ts: snapshot.ts,
      stale: false,
      items: { ok: "online", fail: "offline", hang: "offline" },
    });
  });

  it("becomes stale after 45s without a completed cycle", async () => {
    let current = 1000;
    const tracker = createStatusTracker({
      listCameras: async () => [makeCamera("a")],
      prober: async () => ({ ok: true }),
      now: () => current,
      delayMs: 0,
    });
    await tracker.runCycle();
    expect(tracker.getPublicSnapshot()).toMatchObject({ ts: 1000, stale: false });
    current = 1000 + 45000;
    expect(tracker.getPublicSnapshot().stale).toBe(false);
    current = 1000 + 45001;
    expect(tracker.getPublicSnapshot().stale).toBe(true);
  });

  it("is single-flight and probes cameras sequentially", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const probed: string[] = [];
    const prober: StatusProber = async (camera) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      probed.push(camera.id);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return { ok: true };
    };
    const tracker = createStatusTracker({
      listCameras: async () => [makeCamera("a"), makeCamera("b"), makeCamera("c")],
      prober,
      delayMs: 0,
    });

    const first = tracker.runCycle();
    const second = tracker.runCycle();
    expect(second).toBe(first);
    await Promise.all([first, second]);

    expect(probed).toEqual(["a", "b", "c"]);
    expect(maxInFlight).toBe(1);
  });

  it("excludes inactive/non-public cameras and drops removed cameras from the map", async () => {
    let cameras = [
      makeCamera("a"),
      makeCamera("off", { isActive: false }),
      makeCamera("private", { isPublic: false }),
    ];
    const probed: string[] = [];
    const tracker = createStatusTracker({
      listCameras: async () => cameras,
      prober: async (camera) => {
        probed.push(camera.id);
        return { ok: true };
      },
      delayMs: 0,
    });

    await tracker.runCycle();
    expect(probed).toEqual(["a"]);
    expect(Object.keys(tracker.getPublicSnapshot().items)).toEqual(["a"]);

    cameras = [makeCamera("b")];
    await tracker.runCycle();
    expect(tracker.getPublicSnapshot().items).toEqual({ b: "online" });
  });

  it("strips credentials from status errors", () => {
    const cleaned = sanitizeStatusError(
      new Error("gagal rtsp://user:pass@192.0.2.10:554/cam/ch1"),
    );
    expect(cleaned).not.toContain("pass");
    expect(cleaned).toContain("rtsp://***:***@");
  });
});
