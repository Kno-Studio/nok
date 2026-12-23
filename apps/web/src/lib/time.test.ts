import { describe, expect, it } from "vitest";
import { age, day, until } from "./time";

describe("time copy", () => {
  it("says how long ago, shortest unit first", () => {
    expect(age(1_000, 1_000)).toBe("now");
    expect(age(0, 5 * 60_000)).toBe("5m");
    expect(age(0, 3 * 3_600_000)).toBe("3h");
    expect(age(0, 2 * 86_400_000)).toBe("2d");
  });

  it("says how long until a reset", () => {
    expect(until(2 * 3_600_000 + 14 * 60_000, 0)).toBe("2h 14m");
    expect(until(9 * 60_000, 0)).toBe("9m");
    expect(until(2 * 3_600_000 - 1, 0)).toBe("2h 0m");
    expect(until(75 * 3_600_000, 0)).toBe("3d 3h");
  });

  it("names the day of a reset", () => {
    const now = new Date(2026, 0, 5, 22).getTime();
    const hours = (n: number) => now + n * 3_600_000;
    expect(day(hours(1), now)).toBe("today");
    expect(day(hours(3), now)).toBe("tomorrow");
    expect(day(hours(50), now)).toMatch(/^on /);
  });
});
