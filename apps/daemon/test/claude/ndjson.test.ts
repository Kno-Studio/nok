import { describe, expect, it } from "vitest";
import { createLineSplitter } from "../../src/adapters/claude/ndjson.ts";

function split(chunks: (string | Uint8Array)[]): string[] {
  const lines: string[] = [];
  const splitter = createLineSplitter((line) => lines.push(line));
  for (const chunk of chunks) splitter.push(chunk);
  splitter.flush();
  return lines;
}

describe("createLineSplitter", () => {
  it("joins a line split across chunks", () => {
    expect(split(['{"a":', '1}\n{"b"', ":2}\n"])).toEqual(['{"a":1}', '{"b":2}']);
  });

  it("emits a last line without a newline on flush and skips blank lines", () => {
    expect(split(["one\n\n\n", "two"])).toEqual(["one", "two"]);
  });

  it("keeps a multi-byte character split across chunks intact", () => {
    const bytes = new TextEncoder().encode("café ✓\n");
    expect(split([bytes.slice(0, 4), bytes.slice(4, 7), bytes.slice(7)])).toEqual(["café ✓"]);
  });
});
