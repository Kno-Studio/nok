import { describe, expect, it } from "vitest";
import { paletteScore } from "./palette-match";

describe("paletteScore", () => {
  it("needs every word, in any order", () => {
    expect(paletteScore("Add rate limiting Storefront", "store rate")).toBeGreaterThan(0);
    expect(paletteScore("Add rate limiting Storefront", "rate pickup")).toBe(0);
    expect(paletteScore("New thread", "nwtd")).toBe(0);
  });

  it("ranks the start of the text, then of a word, then anywhere", () => {
    const scores = ["Terminal", "Open terminal", "Interminable"].map((t) =>
      paletteScore(t, "termin"),
    );
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(new Set(scores).size).toBe(3);
  });
});
