import { beforeAll, describe, expect, it, vi } from "vitest";
import { splash } from "./canvas.ts";
import { drawings, type FigureName } from "./index.ts";
import { isKnock } from "./knock.ts";

/** A canvas that only notes the numbers it was given. */
function fakeCanvas() {
  const numbers: number[] = [];
  let marks = 0;
  const g = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) =>
      target[key] ??
      ((...args: unknown[]) => {
        if (key === "stroke" || key === "rect") marks++;
        numbers.push(...args.filter((arg) => typeof arg === "number"));
      }),
    set: (target, key, value) => {
      if (typeof value === "number") numbers.push(value);
      target[key] = value;
      return true;
    },
  });
  return { g: g as unknown as CanvasRenderingContext2D, numbers, marks: () => marks };
}

/** Paths note their numbers on the canvas of the test that is running. */
let shared = fakeCanvas();

beforeAll(() => {
  vi.stubGlobal(
    "Path2D",
    class {
      rect = (...at: number[]) => (shared.g.rect as (...at: number[]) => void)(...at);
      moveTo = (...at: number[]) => (shared.g.moveTo as (...at: number[]) => void)(...at);
      lineTo = (...at: number[]) => (shared.g.lineTo as (...at: number[]) => void)(...at);
      closePath() {}
    },
  );
});

describe.each(Object.keys(drawings) as FigureName[])("%s", (name) => {
  it.each([
    [0, 0],
    [3.7, 1],
    [600, 0.5],
  ])("draws only real numbers at %d seconds, cursor %d near", (t, near) => {
    shared = fakeCanvas();
    const { g, numbers, marks } = shared;
    drawings[name]({
      g,
      w: 340,
      h: 290,
      t,
      ink: "black",
      paper: "white",
      dark: false,
      pointer: { x: 170, y: 145, near },
      taps: [{ x: 170, y: 145, age: 0.4 }],
    });
    expect(marks()).toBeGreaterThan(20);
    expect(numbers.every(Number.isFinite)).toBe(true);
  });
});

describe("splash", () => {
  const tap = { x: 0, y: 0, age: 0.5 };
  it("pushes outwards where its ring is, and nowhere else", () => {
    expect(splash([tap], 130, 0)[0]).toBeGreaterThan(5);
    expect(splash([tap], -130, 0)[0]).toBeLessThan(-5);
    expect(splash([tap], 400, 0)[0]).toBeCloseTo(0);
  });

  it("waits for its turn, then fades away", () => {
    expect(splash([{ ...tap, age: -0.2 }], 10, 0)).toEqual([0, 0]);
    expect(splash([{ ...tap, age: 5 }], 1300, 0)[0]).toBeCloseTo(0);
  });
});

describe("isKnock", () => {
  it("hears nok nok, however it's spelled", () => {
    expect(["nok nok", "xxNok nok", "knock knock", "noknok"].every(isKnock)).toBe(true);
    expect(["nok", "nok no", "book nook"].some(isKnock)).toBe(false);
  });
});
