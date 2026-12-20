import { describe, expect, it } from "vitest";
import { createRing } from "../../src/pty/ring.ts";

describe("createRing", () => {
  it("keeps everything under the limit", () => {
    const ring = createRing(10);
    ring.push("abc");
    ring.push("def");
    expect(ring.text()).toBe("abcdef");
  });

  it("drops the oldest output past the limit", () => {
    const ring = createRing(5);
    ring.push("abc");
    ring.push("defg");
    expect(ring.text()).toBe("cdefg");
  });

  it("trims a single chunk bigger than the limit", () => {
    const ring = createRing(4);
    ring.push("0123456789");
    expect(ring.text()).toBe("6789");
  });
});
