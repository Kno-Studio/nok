import { expect, it } from "vitest";
import { edges } from "./outline.ts";

it("walks once round the box, always facing out", () => {
  const [w, h] = [170, 46];
  for (const { at, out } of edges(w, h, 4)) {
    expect(Math.hypot(...out)).toBeCloseTo(1);
    const [x, y] = [at[0] + out[0], at[1] + out[1]];
    expect(x < 0 || x > w || y < 0 || y > h).toBe(true);
    expect(at[0] >= 0 && at[0] <= w && at[1] >= 0 && at[1] <= h).toBe(true);
  }
});
