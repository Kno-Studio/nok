import { homedir } from "node:os";
import { join } from "node:path";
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
    expect(events.at(-1)).toEqual({
      type: "done",
      reason: "completed",
      checkpoint: expect.any(String),
    });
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

describe("Claude normaliser file edits", () => {
  const assistant = (id: string, name: string, input: unknown) =>
    JSON.stringify({
      type: "assistant",
      session_id: "s",
      parent_tool_use_id: null,
      message: {
        id: `m-${id}`,
        role: "assistant",
        content: [{ type: "tool_use", id, name, input }],
      },
    });
  const result = (id: string, isError = false) =>
    JSON.stringify({
      type: "user",
      session_id: "s",
      parent_tool_use_id: null,
      message: {
        role: "user",
        content: [{ type: "tool_result", tool_use_id: id, content: "ok", is_error: isError }],
      },
    });

  it("reports a file_edit after a successful edit tool, not after a failed one or a read", () => {
    const n = createClaudeNormalizer();
    const events = [
      assistant("t1", "Edit", { file_path: "/r/a.ts" }),
      result("t1"),
      assistant("t2", "Write", { file_path: "/r/b.ts" }),
      result("t2", true),
      assistant("t3", "Read", { file_path: "/r/c.ts" }),
      result("t3"),
    ].flatMap((line) => n.push(line));
    expect(events.filter((e) => e.type === "file_edit")).toEqual([
      { type: "file_edit", toolCallId: "t1", path: "/r/a.ts" },
    ]);
  });

  it("never reports the denied edit in the recorded turn", () => {
    expect(normalize("read-search-denied-edit.jsonl").some((e) => e.type === "file_edit")).toBe(
      false,
    );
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

describe("Claude normaliser: limits and plans", () => {
  const line = (o: unknown) => JSON.stringify(o);

  it("turns rate limit events into provider-neutral limits", () => {
    const n = createClaudeNormalizer();
    expect(
      n.push(
        line({
          type: "rate_limit_event",
          rate_limit_info: {
            status: "rejected",
            resetsAt: 1_800_000_000,
            rateLimitType: "five_hour",
            utilization: 1,
          },
        }),
      ),
    ).toEqual([
      {
        type: "rate_limit",
        status: "limited",
        window: "5-hour",
        usedPercent: 100,
        resetsAt: 1_800_000_000_000,
      },
    ]);
    expect(
      n.push(line({ type: "rate_limit_event", rate_limit_info: { status: "allowed" } })),
    ).toEqual([
      { type: "rate_limit", status: "allowed", window: null, usedPercent: null, resetsAt: null },
    ]);
  });

  it("reads usage from the limit's own window, where newer versions put it", () => {
    const events = createClaudeNormalizer().push(
      line({
        type: "rate_limit_event",
        rate_limit_info: {
          status: "allowed",
          rateLimitType: "five_hour",
          unifiedWindows: { five_hour: { utilization: 0.08 }, seven_day: { utilization: 0.33 } },
        },
      }),
    );
    expect(events).toMatchObject([
      {
        type: "rate_limit",
        usedPercent: 8,
        windows: [
          { window: "5-hour", usedPercent: 8, resetsAt: null },
          { window: "weekly", usedPercent: 33, resetsAt: null },
        ],
      },
    ]);
  });

  it("shows TodoWrite as a plan, not a tool row", () => {
    const n = createClaudeNormalizer();
    const todos = [
      { content: "Read the code", status: "completed", activeForm: "Reading" },
      { content: "Fix it", status: "in_progress", activeForm: "Fixing" },
    ];
    expect(
      n.push(
        line({
          type: "assistant",
          message: {
            id: "m1",
            content: [{ type: "tool_use", id: "t1", name: "TodoWrite", input: { todos } }],
          },
        }),
      ),
    ).toEqual([
      {
        type: "plan",
        toolCallId: "t1",
        steps: [
          { text: "Read the code", status: "completed" },
          { text: "Fix it", status: "in_progress" },
        ],
      },
    ]);
    expect(
      n.push(
        line({
          type: "user",
          message: { content: [{ type: "tool_result", tool_use_id: "t1", content: "ok" }] },
        }),
      ),
    ).toEqual([]);
  });

  describe("the plan file", () => {
    const config = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude");
    const planPath = join(config, "plans", "add-a-file.md");
    const start = () => {
      const n = createClaudeNormalizer();
      return {
        call: (id: string, name: string, input: object) =>
          n.push(
            line({
              type: "assistant",
              message: { id: "m1", content: [{ type: "tool_use", id, name, input }] },
            }),
          ),
        result: (id: string) =>
          n.push(
            line({
              type: "user",
              message: { content: [{ type: "tool_result", tool_use_id: id, content: "ok" }] },
            }),
          ),
      };
    };
    const submitted = (plan: string) => [
      expect.objectContaining({ name: "ExitPlanMode", input: { plan } }),
    ];

    it("isn't one of the thread's changes", () => {
      const { call, result } = start();
      expect(call("t1", "Write", { file_path: planPath, content: "x" })).toEqual([]);
      expect(result("t1")).toEqual([]);
      const own = { file_path: "/r/shop-api/.claude/plans/ours.md", content: "x" };
      expect(call("t2", "Write", own)).toHaveLength(1);
      expect(result("t2")).toHaveLength(2);
    });

    it("shows the new plan when it's written and submitted in one go", () => {
      const { call } = start();
      call("t1", "Write", { file_path: planPath, content: "new" });
      expect(call("t2", "ExitPlanMode", { plan: "old" })).toEqual(submitted("new"));
    });

    it("adds edits under way, and leaves finished ones alone", () => {
      const { call, result } = start();
      const edit = { file_path: planPath, old_string: "1. Read", new_string: "1. Write $&" };
      call("t1", "Edit", edit);
      expect(call("t2", "ExitPlanMode", { plan: "1. Read\n2. Test" })).toEqual(
        submitted("1. Write $&\n2. Test"),
      );
      result("t1");
      expect(call("t3", "ExitPlanMode", { plan: "1. Read" })).toEqual(submitted("1. Read"));
    });
  });
});
