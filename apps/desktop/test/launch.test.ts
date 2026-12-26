import { expect, it } from "vitest";
import {
  coming,
  covering,
  filled,
  IN,
  LANDED,
  landing,
  leaving,
  melted,
  OUT,
  REST,
  strength,
} from "../src/launch/motion.ts";

it("comes in to rest, and leaves from there until it covers the screen", () => {
  expect([coming(0), coming(IN), coming(IN + REST)]).toEqual([1, 0, 0]);
  expect([leaving(0), leaving(OUT)]).toEqual([0, 1]);
});

it("starts on nothing, and is solid black and ink at rest", () => {
  expect([filled(0), strength(0)]).toEqual([0, 0]);
  expect([filled(IN), strength(IN)]).toEqual([1, 1]);
});

it("keeps some ink while it grows, and has none left when it covers the screen", () => {
  expect(melted(0)).toBe(0);
  expect(melted(OUT * 0.6)).toBeLessThan(0.7);
  expect(melted(OUT)).toBe(1);
});

it("shrinks the app from the whole screen to its window", () => {
  expect([landing(0), landing(LANDED)]).toEqual([0, 1]);
  const screen = { width: 1800, height: 1169 };
  const from = covering({ x: 260, y: 111, width: 1280, height: 820 }, screen);
  expect(from.width / from.height).toBeCloseTo(1280 / 820);
  expect(from.x).toBeLessThanOrEqual(0);
  expect(from.y).toBeLessThanOrEqual(0);
  expect(from.width).toBeGreaterThanOrEqual(screen.width);
  expect(from.height).toBeGreaterThanOrEqual(screen.height);
});
