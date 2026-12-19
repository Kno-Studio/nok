import { describe, expect, it } from "vitest";
import { greeting } from "./greeting";

const at = (hour: number) => new Date(2026, 11, 19, hour, 0, 0);

describe("greeting", () => {
  it("follows the local hour", () => {
    expect(greeting(at(4))).toBe("Good evening");
    expect(greeting(at(5))).toBe("Good morning");
    expect(greeting(at(12))).toBe("Good afternoon");
    expect(greeting(at(18))).toBe("Good evening");
  });
});
