import { beforeAll, describe, expect, it, vi } from "vitest";
import { drawings, type FigureName } from "./index.ts";

/** A canvas that only notes the numbers it was given. */
function fakeCanvas() {
  const numbers: number[] = [];
  let strokes = 0;
  const g = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) =>
      target[key] ??
      ((...args: unknown[]) => {
        if (key === "stroke") strokes++;
        numbers.push(...args.filter((arg) => typeof arg === "number"));
      }),
    set: (target, key, value) => {
      if (typeof value === "number") numbers.push(value);
      target[key] = value;
      return true;
    },
  });
  return { g: g as unknown as CanvasRenderingContext2D, numbers, strokes: () => strokes };
}

beforeAll(() => {
  vi.stubGlobal("Path2D", class {});
});

describe.each(Object.keys(drawings) as FigureName[])("%s", (name) => {
  it.each([0, 3.7, 600])("draws only real numbers at %d seconds", (t) => {
    const { g, numbers, strokes } = fakeCanvas();
    drawings[name]({ g, w: 340, h: 290, t, ink: "black", paper: "white" });
    expect(strokes()).toBeGreaterThan(20);
    expect(numbers.every(Number.isFinite)).toBe(true);
  });
});
