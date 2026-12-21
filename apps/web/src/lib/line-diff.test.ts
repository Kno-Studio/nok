import { describe, expect, it } from "vitest";
import { countLines, lineDiff } from "./line-diff";

describe("lineDiff", () => {
  it("leaves the lines an edit kept out of the count", () => {
    const diff = lineDiff("a\nold\nb\nc", "a\nnew\nb\nextra\nc");
    expect(diff).toEqual([
      [" ", "a"],
      ["-", "old"],
      ["+", "new"],
      [" ", "b"],
      ["+", "extra"],
      [" ", "c"],
    ]);
    expect(countLines(diff)).toEqual({ additions: 2, deletions: 1 });
  });

  it("handles pure insertions, deletions and no change", () => {
    expect(countLines(lineDiff("", "x\ny"))).toEqual({ additions: 2, deletions: 0 });
    expect(countLines(lineDiff("x\ny", "y"))).toEqual({ additions: 0, deletions: 1 });
    expect(countLines(lineDiff("x", "x"))).toEqual({ additions: 0, deletions: 0 });
  });

  it("falls back to removed then added for a huge rewrite", () => {
    const text = (p: string) => Array.from({ length: 600 }, (_, i) => `${p}${i}`).join("\n");
    expect(countLines(lineDiff(text("a"), text("b")))).toEqual({ additions: 600, deletions: 600 });
  });
});
