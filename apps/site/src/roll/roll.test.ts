import { describe, expect, it } from "vitest";
import { blockTransform, roll } from "./geometry.ts";

const H = 900;

describe("roll", () => {
  it("stays put in the middle and falls away towards the edges", () => {
    const depths = [0, 100, 200, 300, 400].map((v) => -roll(v, H).z);
    expect(depths[0]).toBeCloseTo(0);
    expect(depths).toEqual(depths.toSorted((a, b) => a - b));
  });

  it("bends the top and bottom by the same amount", () => {
    const [top, bottom] = [roll(-450, H), roll(450, H)];
    expect(bottom.z).toBeLessThan(0);
    expect(top.z).toBeCloseTo(bottom.z);
    expect(top.y).toBeCloseTo(-bottom.y);
  });

  it("has no jumps, so blocks that touch keep touching", () => {
    for (let v = -2000; v < 2000; v++) {
      const [a, b] = [roll(v, H), roll(v + 1, H)];
      expect(Math.hypot(b.y - a.y, b.z - a.z)).toBeLessThanOrEqual(1.001);
    }
  });

  it("is flat at zero strength", () => {
    expect(roll(450, H, 0)).toEqual({ y: 450, z: 0 });
  });
});

it("does nothing at zero strength", () => {
  expect(blockTransform({ top: -50, left: -300, height: 100 }, H, 0)).toBe(
    "translate(300.00px, 50.00px) perspective(1035.00px) translate3d(-300.00px, -50.00px, 0.00px) rotateX(0.0000rad) scaleY(1.0000)",
  );
});
