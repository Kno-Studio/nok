import { describe, expect, it } from "vitest";
import { currentUsage } from "./agents";

describe("currentUsage", () => {
  const limit = { status: "allowed" as const, window: "5-hour", usedPercent: 38, resetsAt: 100 };

  it("counts only while its window lasts", () => {
    expect(currentUsage(limit, 99)).toBe(38);
    expect(currentUsage(limit, 100)).toBeNull();
    expect(currentUsage({ ...limit, resetsAt: null }, 100)).toBe(38);
    expect(currentUsage(undefined)).toBeNull();
  });
});
