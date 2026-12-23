import type { ToolCallView, TranscriptItem } from "@nok/client-runtime";
import { describe, expect, it } from "vitest";
import { workByTurn } from "./turn-work";

const user = (id: string, workedMs?: number): TranscriptItem => ({
  kind: "user",
  id,
  text: id,
  images: [],
  at: null,
  workedMs,
});
const call = (id: string, name = "Bash", input: unknown = {}): ToolCallView => ({
  id,
  name,
  input,
  parentToolUseId: null,
});
const tools = (...calls: ToolCallView[]): TranscriptItem => ({
  kind: "tools",
  id: `tools-${calls[0]?.id}`,
  calls,
});
const reply = (id: string): TranscriptItem => ({
  kind: "assistant",
  id,
  text: id,
  streaming: false,
});

describe("workByTurn", () => {
  it("gathers a turn's steps under the message that started it", () => {
    const items = [
      user("1", 4_000),
      reply("a"),
      tools(call("c1"), call("c2")),
      reply("b"),
      tools(call("c3")),
      user("2"),
      tools(call("c4")),
    ];
    const work = workByTurn(items);
    expect([...work.keys()]).toEqual([0, 5]);
    expect(work.get(0)?.steps.map((s) => s.id)).toEqual(["c1", "c2", "c3"]);
    expect(work.get(0)).toMatchObject({ workedMs: 4_000, last: false });
    expect(work.get(5)).toMatchObject({ workedMs: null, last: true });
  });

  it("leaves out a proposed plan, which stays in the chat", () => {
    const plan = call("p", "ExitPlanMode", { plan: "1. Do it" });
    expect(workByTurn([user("1"), tools(call("c1"), plan)]).get(0)?.steps).toHaveLength(1);
  });
});
