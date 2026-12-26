import { expect, it } from "vitest";
import { INTRO, particles, size } from "./intro.ts";

it("shrinks from filling the window", () => {
  expect(size(0)).toBe(1);
  expect(size(0.5)).toBe(0);
});

it("lets every particle finish, in under 1.3 seconds", () => {
  const all = particles(() => 1);
  const longest = Math.max(...all.map(({ starts, life }) => starts + life));
  expect(0.52 + longest).toBeLessThanOrEqual(INTRO + 1e-9);
  expect(INTRO).toBeLessThan(1.3);
});
