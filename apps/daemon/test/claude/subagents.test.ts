import { describe, expect, it } from "vitest";
import { createClaudeAdapter } from "../../src/adapters/claude/run-turn.ts";
import { createClaudeSubagents } from "../../src/adapters/claude/subagents.ts";
import { fakeSpawn } from "../helpers/fake-process.ts";
import { claudeFixture, collect } from "../helpers/fixtures.ts";
import { replies, subagentLog } from "../helpers/subagent-log.ts";

const fixture = claudeFixture("subagents.jsonl");
const REPOS = [{ name: "repo", path: "/repo" }];

describe("Claude sub-agents", () => {
  it("reports each one apart from the main thread, with its steps and answer", async () => {
    const { subagents, startSubagent } = subagentLog();
    const run = createClaudeAdapter({ spawn: fakeSpawn({ stdout: fixture }) });
    const main = await collect(run({ repos: REPOS, prompt: "go", startSubagent }));

    expect(subagents.map((s) => s.title)).toEqual(["Read README.md title", "Count notes.md total"]);
    expect(subagents[0]?.prompt).toContain("report its title");
    // The first one's answer comes only in the notice that it finished.
    expect(subagents.map((s) => replies(s.events))).toEqual([["Storefront"], ["42"]]);
    for (const s of subagents) {
      expect(s.events.filter((e) => e.type === "tool_call")).toHaveLength(1);
      expect(s.events.at(-1)).toEqual({ type: "done", reason: "completed" });
    }

    const calls = main.flatMap((e) => (e.type === "tool_call" ? [e] : []));
    expect(calls.map((c) => c.toolCallId)).toEqual(subagents.map((s) => s.toolCallId));
    expect(main.at(-1)).toEqual({
      type: "done",
      reason: "completed",
      checkpoint: expect.any(String),
    });
  });

  it("shows a report handed back through Claude's own tool as the answer", () => {
    const { subagents, startSubagent } = subagentLog();
    const tracker = createClaudeSubagents(startSubagent);
    const nested = (type: string, content: unknown[]) => ({
      type,
      parent_tool_use_id: "call_1",
      message: { id: `m_${type}`, role: type, content },
    });
    const report = { type: "tool_use", id: "t1", name: "SubagentHandback" };
    for (const line of [
      {
        type: "system",
        subtype: "task_started",
        task_type: "local_agent",
        task_id: "a1",
        tool_use_id: "call_1",
        description: "Count notes",
        prompt: "Count them",
      },
      nested("assistant", [{ ...report, input: { message: "There are 42." } }]),
      nested("user", [{ type: "tool_result", tool_use_id: "t1", content: "delivered" }]),
      {
        type: "system",
        subtype: "task_notification",
        task_id: "a1",
        status: "completed",
        summary: "This agent's report was delivered to you as a message.",
      },
    ]) {
      expect(tracker.push(line)).toBe(true);
    }
    expect(replies(subagents[0]?.events ?? [])).toEqual(["There are 42."]);
    expect(subagents[0]?.events.map((e) => e.type)).toEqual(["message", "done"]);
  });

  it("sends a request to the sub-agent whose call it is", async () => {
    const { subagents, startSubagent } = subagentLog();
    const tracker = createClaudeSubagents(startSubagent);
    for (const line of fixture.split("\n").filter(Boolean)) tracker.push(JSON.parse(line));
    const call = subagents[0]?.events.find((e) => e.type === "tool_call");
    const toolCallId = call?.type === "tool_call" ? call.toolCallId : "";
    const request = { toolName: "Bash", input: {}, toolCallId };

    await tracker.approver(request)?.(request);
    expect(subagents[0]?.asked).toEqual([request]);
    expect(tracker.approver({ ...request, toolCallId: "main" })).toBeUndefined();
  });

  it("ends the ones still working when Claude exits", async () => {
    const { subagents, startSubagent } = subagentLog();
    const lines = fixture.split("\n").filter((l) => !l.includes('"task_notification"'));
    const run = createClaudeAdapter({ spawn: fakeSpawn({ stdout: lines.join("\n") }) });
    await collect(run({ repos: REPOS, prompt: "go", startSubagent }));
    expect(subagents.map((s) => s.events.at(-1))).toEqual([
      { type: "done", reason: "interrupted" },
      { type: "done", reason: "interrupted" },
    ]);
  });
});
