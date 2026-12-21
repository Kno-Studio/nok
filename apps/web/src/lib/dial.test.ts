import { flick, lineAt, lineWidth, visibleLines } from "@nok/ui/lib/dial";
import { describe, expect, it } from "vitest";

describe("dial", () => {
  it("finds the line under the pointer", () => {
    expect(lineAt(4, 0)).toBe(4);
    expect(lineAt(4, 25)).toBe(6);
    expect(lineAt(4, -12)).toBe(3);
  });

  it("carries a flick on in its direction, up to a limit", () => {
    expect(flick(0.01)).toBeCloseTo(2.2);
    expect(flick(-5)).toBe(-20);
  });

  it("is longest in the middle and under the pointer", () => {
    expect(lineWidth(0, null)).toBeGreaterThan(lineWidth(1, null));
    expect(lineWidth(5, 0)).toBe(lineWidth(0, null));
  });

  it("draws only the lines in reach", () => {
    expect(visibleLines(0, 3)).toEqual([0, 1, 2]);
    expect(visibleLines(50, 100)).toHaveLength(17);
    expect(visibleLines(0, 0)).toEqual([]);
  });
});
