import { expect, it } from "vitest";
import { inkAt } from "./infinity.ts";
import { onDrum } from "./letters.ts";

it("puts the most ink at the head, and trails it behind", () => {
  expect(inkAt(0.5, 0.5, 1, 0.5)).toBe(1);
  expect(inkAt(0.4, 0.5, 1, 0.5)).toBeGreaterThan(inkAt(0.2, 0.5, 1, 0.5));
  expect(inkAt(0.7, 0.5, 1, 0.5)).toBe(0);
  expect(inkAt(0.7, 0.5, -1, 0.5)).toBeGreaterThan(0);
  expect(inkAt(0.95, 0.05, 1, 0.5)).toBeGreaterThan(0);
});

it("shows a letter whole in front and hides the next one", () => {
  expect(onDrum(0, 25)).toEqual({ y: 0, tall: 1 });
  expect(onDrum((25 * Math.PI) / 2, 25)).toBeUndefined();
});
