import { describe, expect, it } from "vitest";
import { greeting } from "./greeting";

const at = (day: number, hour: number) => greeting(new Date(2027, 0, day, hour));

describe("greeting", () => {
  it("follows the clock", () => {
    expect(at(3, 8)).toBe("Good morning. What’s first?");
    expect(at(3, 14)).toBe("What should we work on?");
    expect(at(3, 20)).toBe("Good evening. What’s next?");
    expect(at(4, 2)).toBe("Still up? What’s left?");
  });

  it("knows a Friday afternoon", () => {
    expect(at(8, 16)).toBe("It’s Friday. Ship something small?");
    expect(at(8, 10)).not.toContain("Friday");
  });

  it("changes from day to day, and stays put within one", () => {
    expect(at(4, 14)).not.toBe(at(5, 14));
    expect(at(4, 13)).toBe(at(4, 17));
  });
});
