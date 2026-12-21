import { describe, expect, it } from "vitest";
import { liveWindows } from "./agents";

describe("liveWindows", () => {
  const window = (name: string, usedPercent: number | null, resetsAt: number | null) => ({
    window: name,
    usedPercent,
    resetsAt,
  });

  it("puts the fullest window first and drops those that reset or say nothing", () => {
    const windows = [
      window("5-hour", 38, 100),
      window("weekly", 60, null),
      window("weekly Opus", null, 200),
      window("monthly", 90, 50),
    ];
    expect(liveWindows(windows, 99).map((w) => w.window)).toEqual(["weekly", "5-hour"]);
    expect(liveWindows(windows, 100).map((w) => w.window)).toEqual(["weekly"]);
    expect(liveWindows(undefined)).toEqual([]);
  });
});
