import type { AgentEvent } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { createClaudeNormalizer } from "../../src/adapters/claude/normalize.ts";
import { claudeFixture } from "../helpers/fixtures.ts";

function normalize(fixture: string): AgentEvent[] {
  const normalizer = createClaudeNormalizer();
  return claudeFixture(fixture)
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => normalizer.push(line));
}

describe("Claude normaliser on a recorded turn", () => {
  const events = normalize("read-search-denied-edit.jsonl");
  const byType = <T extends AgentEvent["type"]>(type: T) =>
    events.filter((e): e is Extract<AgentEvent, { type: T }> => e.type === type);

  it("starts with the session and ends with done", () => {
    expect(events[0]).toMatchObject({ type: "session_started", provider: "claude" });
    expect(events.at(-1)).toEqual({ type: "done", reason: "completed" });
  });

  it("emits every tool call, in order, at the top level", () => {
    expect(byType("tool_call").map((e) => [e.name, e.parentToolUseId])).toEqual([
      ["Read", null],
      ["Bash", null],
      ["Edit", null],
    ]);
  });

  it("pairs each tool call with its result and marks the denied edit", () => {
    const calls = byType("tool_call");
    const results = byType("tool_result");
    expect(results.map((r) => r.toolCallId)).toEqual(calls.map((c) => c.toolCallId));
    expect(results.map((r) => r.denied)).toEqual([false, false, true]);
    expect(results[2]?.isError).toBe(true);
    expect(results[0]?.output).toContain("# Demo app");
  });

  it("streams text deltas that add up to the final message", () => {
    const final = byType("message").at(-1);
    const streamed = byType("message_delta")
      .filter((d) => d.messageId === final?.messageId)
      .map((d) => d.text)
      .join("");
    expect(final?.role).toBe("assistant");
    expect(streamed).toBe(final?.text);
  });

  it("reports usage before done", () => {
    const usage = byType("usage")[0];
    expect(usage?.outputTokens).toBeGreaterThan(0);
    expect(events.at(-2)?.type).toBe("usage");
  });
});

describe("Claude normaliser on a resumed turn", () => {
  it("keeps the same session id", () => {
    const first = normalize("read-search-denied-edit.jsonl")[0];
    const second = normalize("resume-followup.jsonl")[0];
    expect(second).toEqual(first);
  });
});

describe("Claude normaliser edge cases", () => {
  it("counts non-JSON lines and ignores unknown messages", () => {
    const normalizer = createClaudeNormalizer();
    expect(normalizer.push("not json")).toEqual([]);
    expect(normalizer.push('{"type":"system","subtype":"something_new"}')).toEqual([]);
    expect(normalizer.stats).toEqual({ invalid: 1, ignored: 1 });
  });

  it("maps an error result to error + failed", () => {
    const normalizer = createClaudeNormalizer();
    const events = normalizer.push(
      JSON.stringify({
        type: "result",
        subtype: "error_max_turns",
        is_error: true,
        result: "Out of turns.",
      }),
    );
    expect(events).toEqual([
      { type: "error", message: "Out of turns." },
      { type: "done", reason: "failed" },
    ]);
  });

  it("drops subagent text but keeps subagent tool calls with their parent", () => {
    const normalizer = createClaudeNormalizer();
    const events = normalizer.push(
      JSON.stringify({
        type: "assistant",
        parent_tool_use_id: "toolu_parent",
        message: {
          id: "msg_sub",
          content: [
            { type: "text", text: "sub thinking out loud" },
            { type: "tool_use", id: "toolu_child", name: "Grep", input: { pattern: "x" } },
          ],
        },
      }),
    );
    expect(events).toEqual([
      {
        type: "tool_call",
        toolCallId: "toolu_child",
        name: "Grep",
        input: { pattern: "x" },
        parentToolUseId: "toolu_parent",
      },
    ]);
  });
});
