import { describe, expect, it } from "vitest";
import { sameRtspTarget } from "./resync";

describe("sameRtspTarget", () => {
  it("ignores credentials (MediaMTX redacts them)", () => {
    expect(
      sameRtspTarget(
        "rtsp://<redacted>:<redacted>@192.168.2.108:554/cam/realmonitor?channel=1&subtype=1",
        "rtsp://admin:secret@192.168.2.108:554/cam/realmonitor?channel=1&subtype=1",
      ),
    ).toBe(true);
  });

  it("detects host/path/channel changes", () => {
    expect(
      sameRtspTarget(
        "rtsp://admin:a@192.168.2.108:554/cam/realmonitor?channel=1&subtype=1",
        "rtsp://admin:b@192.168.2.108:554/cam/realmonitor?channel=2&subtype=1",
      ),
    ).toBe(false);
    expect(
      sameRtspTarget(
        "rtsp://admin:a@192.168.2.108:554/cam/realmonitor?channel=1&subtype=1",
        "rtsp://admin:b@192.168.2.109:554/cam/realmonitor?channel=1&subtype=1",
      ),
    ).toBe(false);
  });

  it("handles credentials with percent-encoded characters", () => {
    expect(
      sameRtspTarget(
        "rtsp://<redacted>:<redacted>@10.0.0.5:554/live",
        "rtsp://user:p%40ss%20word@10.0.0.5:554/live",
      ),
    ).toBe(true);
  });

  it("normalizes trailing slashes", () => {
    expect(sameRtspTarget("rtsp://a:b@host:554/live/", "rtsp://host:554/live")).toBe(true);
    expect(sameRtspTarget("rtsp://a:b@host:554/live", "rtsp://host:554/live/")).toBe(true);
  });
});
