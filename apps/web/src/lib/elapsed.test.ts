import { describe, expect, it } from "vitest";
import { formatElapsed } from "./elapsed";

describe("formatElapsed", () => {
  it("reads like the design", () => {
    expect(formatElapsed(8_000)).toBe("8s");
    expect(formatElapsed(72_000)).toBe("1m 12s");
    expect(formatElapsed(14 * 60_000 + 5_000)).toBe("14m");
    expect(formatElapsed(125 * 60_000)).toBe("2h 5m");
  });
});
