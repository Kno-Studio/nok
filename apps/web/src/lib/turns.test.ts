import type { TranscriptItem } from "@nok/client-runtime";
import { describe, expect, it } from "vitest";
import { positionAt, scrollFor, turnStarts, turnsOf } from "./turns";

const user = (id: string, text: string): TranscriptItem => ({
  kind: "user",
  id,
  text,
  images: [],
  at: null,
});
const reply = (id: string, text: string): TranscriptItem => ({
  kind: "assistant",
  id,
  text,
  streaming: false,
});

describe("turnsOf", () => {
  it("pairs each prompt with the start of its first reply", () => {
    const turns = turnsOf([
      user("1", "Add rate\nlimiting"),
      { kind: "tools", id: "t", calls: [] },
      reply("2", "## Plan\n- Use a **token bucket** in `limits.ts`\n- See [docs](https://x.dev)"),
      reply("3", "Done."),
      user("4", "Run the tests"),
    ]);
    expect(turns.map(({ title, preview }) => [title, preview])).toEqual([
      ["Add rate limiting", "Plan Use a token bucket in limits.ts See docs"],
      ["Run the tests", "No reply yet."],
    ]);
  });

  it("keeps ids apart when a provider reuses them", () => {
    const ids = turnsOf([user("1", "a"), user("1", "b")]).map((t) => t.id);
    expect(new Set(ids).size).toBe(2);
  });
});

describe("turn positions", () => {
  const starts = turnStarts([32, 532, 1232, 1532], 1400, 32);

  it("follows the scroll offset, part way through a turn too", () => {
    expect(starts).toEqual([0, 500, 1200, 1400]);
    expect(positionAt(starts, 0)).toBe(0);
    expect(positionAt(starts, 250)).toBe(0.5);
    expect(positionAt(starts, 1200)).toBe(2);
  });

  it("is the last turn at the bottom, however short it is", () => {
    expect(positionAt(starts, 1400)).toBe(3);
    expect(positionAt(turnStarts([32, 532], 0, 32), 0)).toBe(1);
  });

  it("goes back to the same offset", () => {
    for (const top of [0, 130, 500, 777, 1300]) {
      expect(scrollFor(starts, positionAt(starts, top))).toBeCloseTo(top);
    }
  });
});

describe("turns with images", () => {
  it("names an image-only message by its images", () => {
    const item: TranscriptItem = { kind: "user", id: "u", text: "", images: ["a", "b"], at: null };
    expect(turnsOf([item])[0]?.title).toBe("2 images");
  });
});
