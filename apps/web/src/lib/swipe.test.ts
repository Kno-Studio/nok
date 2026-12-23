import { spring } from "@nok/ui/lib/spring";
import {
  beginSwipe,
  type Fingers,
  letGo,
  type Swipe,
  stretch,
  swipe,
  unstretch,
} from "@nok/ui/lib/swipe";
import { describe, expect, it } from "vitest";

const WIDTH = 300;
const PAGES = 3;

/** Wheel events 16ms apart, starting at rest on page 1 of 3 unless told otherwise. */
function play(
  deltas: [dx: number, dy?: number][],
  { fingers = "down" as Fingers, position = 1, rest = 1 } = {},
): Swipe {
  return deltas.reduce<Swipe>(
    (s, [dx, dy = 0], i) => swipe(s, { dx, dy, at: i * 16, width: WIDTH, fingers, position, rest }),
    beginSwipe(0, position, rest),
  );
}
const times = (n: number, dx: number): [number][] => Array.from({ length: n }, () => [dx]);
const target = (s: Swipe, held = 0) => letGo(s, s.at + held, PAGES).page;

describe("with fingers on the trackpad", () => {
  it("keeps the page under the fingers, however the speed changes", () => {
    const s = play([[10], [40], [20], [4], [-8], [2]]);
    expect(s.position).toBeCloseTo(1 + 68 / WIDTH);
    expect(s.spent).toBe(false);
  });

  it("turns the page on a flick, however short", () => {
    expect(target(play([[10], [30]]))).toBe(2);
    expect(target(play([[-10], [-30]]))).toBe(0);
  });

  it("goes to the nearest page after a pause", () => {
    expect(target(play(times(20, 6)), 200)).toBe(1);
    expect(target(play(times(30, 6)), 200)).toBe(2);
  });

  it("goes back when the swipe turns back before letting go", () => {
    expect(target(play([...times(10, 20), [-10], [-20], [-20], [-20], [-20]]))).toBe(1);
  });

  it("goes on from pages still springing, either way", () => {
    const moving = { position: 1.4, rest: 2 };
    expect(play([[-15]], moving).position).toBeCloseTo(1.35);
    expect(target(play([[-15], [-30]], moving))).toBe(1);
    expect(target(play([[15], [30]], { position: 0.4, rest: 1 }))).toBe(2);
  });

  it("picks up pages where they are, not where they were when fingers landed", () => {
    const landed = beginSwipe(0, 1.4, 2);
    const input = { dy: 0, width: WIDTH, fingers: "down", rest: 2 } as const;
    const first = swipe(landed, { ...input, dx: 1, at: 16, position: 1.6 });
    expect(swipe(first, { ...input, dx: 6, at: 32, position: 1.8 }).position).toBeCloseTo(1.82);
  });

  it("turns one page per swipe", () => {
    expect(play(times(40, 30), { position: 0, rest: 0 }).position).toBe(1);
  });

  it("leaves scrolling up and down alone", () => {
    expect(
      play([
        [1, 10],
        [20, 12],
      ]).sideways,
    ).toBe(false);
  });
});

describe("without knowing about fingers", () => {
  const fingers = null;

  it("takes slowing down after a flick as letting go, and ignores the momentum", () => {
    const s = play([[10], [30], [15], [12], [8]], { fingers });
    expect(s.spent).toBe(true);
    expect(s.position).toBeCloseTo(1 + 55 / WIDTH);
    expect(target(s)).toBe(2);
  });

  it("notices fingers again when the momentum turns or speeds up", () => {
    const flick: [number][] = [[10], [40], [20], [6]];
    const moving = { fingers, position: 1.9, rest: 2 } as const;
    expect(play([...flick, [-2], [-4]], moving)).toMatchObject({ base: 2, spent: false });
    expect(play([...flick, [2], [5], [14]], moving)).toMatchObject({ base: 2, spent: false });
  });
});

describe("past the ends", () => {
  it("gives less and less, and never lets go of the page", () => {
    expect(stretch(1.5, PAGES)).toBe(1.5);
    const [a, b] = [stretch(2.2, PAGES) - 2, stretch(2.4, PAGES) - 2];
    expect(a).toBeLessThan(0.2);
    expect(b - a).toBeLessThan(a);
    expect(stretch(-5, PAGES)).toBeGreaterThan(-0.3);
    expect(target(play(times(20, 10), { position: 2, rest: 2 }))).toBe(2);
  });

  it("can be picked up where it is", () => {
    for (const p of [-0.4, 1.3, 2.7]) expect(unstretch(stretch(p, PAGES), PAGES)).toBeCloseTo(p);
  });
});

describe("spring", () => {
  it("starts at the speed it was let go with, and never overshoots", () => {
    const at = spring(1.5, 2, 4);
    expect((at(0.001) - at(0)) / 0.001).toBeCloseTo(4, 0);
    for (let t = 0; t < 1; t += 0.01) expect(spring(1.5, 2, 50)(t)).toBeLessThanOrEqual(2);
    expect(at(0.35)).toBeGreaterThan(1.98);
  });
});
