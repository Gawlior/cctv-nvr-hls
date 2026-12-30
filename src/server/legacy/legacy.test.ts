import { describe, expect, it } from "vitest";
import {
  aggregateVisitTimes,
  createVisitAggregator,
  jakartaDateKey,
} from "./visit-stats";
import {
  groupInputSchema,
  legacyCctvUpdateSchema,
  profileUpdateSchema,
  wifiInputSchema,
} from "./schemas";

describe("visit stats", () => {
  const fixedNow = new Date("2026-12-30T02:00:00.000Z"); // 2026-12-30 09:00 WIB

  it("derives Asia/Jakarta date key across UTC day boundary", () => {
    expect(jakartaDateKey(new Date("2026-12-29T18:30:00.000Z"))).toBe("2026-12-30");
  });

  it("aggregates total, today, and rolling 30 days from tuple chunks", () => {
    const agg = createVisitAggregator(fixedNow);
    const chunk = [
      "(1, '1.1.1.1', 'UA', 'https://x/', '2026-12-30 08:00:00'),",
      "(2, '1.1.1.1', 'UA', 'https://x/', '2026-12-29 23:59:59'),",
      "(3, '1.1.1.1', 'UA', 'https://x/', '2026-12-01 00:00:00'),",
      "(4, '1.1.1.1', 'UA', 'https://x/', '2026-11-30 23:59:59');",
    ].join("\n");
    agg.addChunk(chunk);
    expect(agg.counts).toEqual({ visitsTotal: 4, visitsToday: 1, visits30d: 3 });
  });

  it("counts today boundary at the start of the day and ignores future dates", () => {
    const counts = aggregateVisitTimes(
      [
        "2026-12-30 00:00:00",
        "2026-12-30 23:59:59",
        "2026-12-31 00:00:00",
        "2026-11-30 23:59:59",
        "2026-12-01 00:00:00",
      ],
      fixedNow,
    );
    expect(counts).toEqual({ visitsTotal: 5, visitsToday: 2, visits30d: 3 });
  });

  it("handles multiple tuples per line without double counting", () => {
    const agg = createVisitAggregator(fixedNow);
    agg.addChunk(
      "(1, 'a', 'b', 'c', '2026-12-30 01:02:03'),(2, 'd', 'e', 'f', '2026-12-29 01:02:03');",
    );
    expect(agg.counts.visitsTotal).toBe(2);
    expect(agg.counts.visitsToday).toBe(1);
  });
});

describe("legacy payload validation", () => {
  it("validates legacy cctv partial update and rejects bad types", () => {
    expect(
      legacyCctvUpdateSchema.parse({
        name: " Kamera ",
        groupId: "2",
        latitude: "-7.8",
        isActive: false,
      }),
    ).toEqual({
      name: "Kamera",
      groupId: 2,
      latitude: -7.8,
      isActive: false,
    });
    expect(() => legacyCctvUpdateSchema.parse({ isActive: "false" })).toThrow();
    expect(() => legacyCctvUpdateSchema.parse({ latitude: "abc" })).toThrow();
  });

  it("requires group name and applies defaults", () => {
    expect(groupInputSchema.parse({ name: " Grup A " })).toEqual({
      name: "Grup A",
      cabangId: 1,
      sortOrder: 0,
    });
    expect(() => groupInputSchema.parse({ name: "  " })).toThrow();
  });

  it("validates wifi coordinates and optional updates", () => {
    const parsed = wifiInputSchema.parse({
      name: "Titik A",
      latitude: -7.8,
      longitude: 110.3,
    });
    expect(parsed.ssid).toBe("");
    expect(() => wifiInputSchema.parse({ name: "X", latitude: 91, longitude: 0 })).toThrow();
  });

  it("validates profile partial fields", () => {
    expect(profileUpdateSchema.parse({ name: "CCTV", timeZone: "Asia/Jakarta" })).toEqual({
      name: "CCTV",
      timeZone: "Asia/Jakarta",
    });
  });
});
