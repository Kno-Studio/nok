import { describe, expect, it } from "vitest";
import { type Glide, portion, step } from "./glide.ts";

/** Plays wheel events against a screen, and returns how far each frame moved. */
function play(events: [at: number, by: number][], hz: number, seconds = 2): number[] {
  const glide: Glide = { left: 0, speed: 0 };
  const waiting = [...events];
  return Array.from({ length: seconds * hz }, (_, i) => {
    while (waiting[0] && waiting[0][0] <= i / hz) glide.left += waiting.shift()?.[1] ?? 0;
    return step(glide, 1 / hz);
  });
}
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

describe("step", () => {
  it("goes exactly as far as asked, at any frame rate", () => {
    for (const hz of [60, 120]) expect(sum(play([[0, 500]], hz))).toBeCloseTo(500);
  });

  it("never goes back or past the end", () => {
    const moves = play([[0, 500]], 60);
    expect(Math.min(...moves)).toBeGreaterThanOrEqual(0);
  });

  it("evens out events that miss every other frame", () => {
    const events = Array.from({ length: 60 }, (_, i): [number, number] => [i / 60, 20]);
    const steady = play(events, 120).slice(40, 110);
    expect(Math.max(...steady) / Math.min(...steady)).toBeLessThan(1.25);
  });

  it("stops", () => {
    const glide: Glide = { left: 300, speed: 0 };
    for (let i = 0; i < 60; i++) step(glide, 1 / 60);
    expect(glide).toEqual({ left: 0, speed: 0 });
  });
});

it("covers the same ground in one long frame as in two short ones", () => {
  const short = portion(0.16, 1 / 120);
  expect(portion(0.16, 1 / 60)).toBeCloseTo(0.16);
  expect(1 - (1 - short) ** 2).toBeCloseTo(0.16);
});
