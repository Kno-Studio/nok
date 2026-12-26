import { expect, it } from "vitest";
import { drum, spacing } from "./logo.ts";

it("starts still and lands on a whole number of logos", () => {
  expect(drum(0, 115)).toEqual({ at: 0, speed: 0 });
  const { at, speed } = drum(1.3, 115);
  expect(at / 115).toBeCloseTo(3, 2);
  expect(Math.abs(speed)).toBeLessThan(1);
});

it("speeds up faster than it slows down", () => {
  const speeds = Array.from({ length: 60 }, (_, i) => drum(i / 100, 115).speed);
  expect(speeds.indexOf(Math.max(...speeds))).toBeLessThan(20);
});

it("leaves one logo in the tile, however tall that is", () => {
  for (const tile of [120, 180]) expect(spacing(tile) - 40).toBeGreaterThan(tile / 2);
});
