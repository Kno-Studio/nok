import { readFile } from "node:fs/promises";
import type { AgentEvent } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { createFakeAdapter, parseRecording } from "../src/adapters/fake.ts";

const fixture = new URL("./fixtures/simple-turn.jsonl", import.meta.url);

describe("fake adapter", () => {
  it("replays a recorded turn in order", async () => {
    const run = createFakeAdapter(parseRecording(await readFile(fixture, "utf8")));
    const seen: AgentEvent["type"][] = [];
    for await (const event of run({ prompt: "read the readme" })) seen.push(event.type);
    expect(seen).toEqual([
      "session_started",
      "message_delta",
      "message_delta",
      "tool_call",
      "tool_result",
      "message",
      "usage",
      "done",
    ]);
  });

  it("names the bad line in a broken recording", () => {
    expect(() => parseRecording('{"type":"done","reason":"completed"}\n{"type":"nope"}')).toThrow(
      /line 2/,
    );
  });
});
