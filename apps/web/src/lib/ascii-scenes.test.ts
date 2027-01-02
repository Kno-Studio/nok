import { frameLines, rippleInk, SCENES } from "@nok/ui/lib/ascii-scenes";
import { describe, expect, it } from "vitest";

// "mark" needs a real canvas.
const names = ["tide", "ink", "tiles", "embers", "dunes", "rain", "stars", "life"] as const;
const inked = (rows: string[][]) => rows.flat().join("").replaceAll(" ", "").length;

describe("scenes", () => {
  it.each(names)("%s fills the grid, stays light and moves", (name) => {
    const { ramp, start } = SCENES[name];
    const frame = start(80, 30);
    const first = frameLines(frame(12), ramp, 80, 30);
    expect(first.every((rows) => rows.length === 30 && rows.every((r) => r.length === 80))).toBe(
      true,
    );
    expect(inked(first)).toBeGreaterThan(10);
    expect(inked(first)).toBeLessThan(80 * 30 * 0.7);
    expect(frameLines(frame(13), ramp, 80, 30)).not.toEqual(first);
  });

  it("catches up cheaply after the window was hidden", () => {
    const frame = SCENES.life.start(80, 30);
    frame(12);
    const from = performance.now();
    frame(100_000);
    expect(performance.now() - from).toBeLessThan(200);
  });

  it("sends a ring out from a click, then lets it go", () => {
    const click = { col: 20, line: 10, at: 0 };
    expect(rippleInk(click, 0.5)(33, 10)).toBeGreaterThan(0.5);
    expect(rippleInk(click, 0.5)(20, 10)).toBe(0);
    expect(rippleInk(click, 3)(33, 10)).toBe(0);
  });
});
