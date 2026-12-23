import type { AgentEvent } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { createCodexNormalizer, rateLimit } from "../../src/adapters/codex/normalize.ts";
import { parseFixture } from "../../src/adapters/codex/replay.ts";
import { codexFixture } from "../helpers/fixtures.ts";

const THREAD = "019b3c1e-0000-7000-8000-000000000001";
const REPO = "/tmp/nok-fixture-repo";

function normalize(name: string, threadId = THREAD): AgentEvent[] {
  const n = createCodexNormalizer({ threadId, cwd: REPO });
  return parseFixture(codexFixture(name))
    .filter((l) => l.method && l.id === undefined)
    .flatMap((l) => n.push(l.method as string, l.params));
}

describe("Codex normalizer", () => {
  const events = normalize("turn-edit.jsonl");

  it("streams the reply and ends with its full text", () => {
    const deltas = events.filter((e) => e.type === "message_delta").map((e) => e.text);
    expect(deltas.join("")).toBe('The README title is now "Hello Nok".');
    expect(events).toContainEqual({
      type: "message",
      messageId: "msg_1",
      role: "assistant",
      text: 'The README title is now "Hello Nok".',
    });
  });

  it("shows commands as Bash rows and a declined one as denied", () => {
    expect(events).toContainEqual({
      type: "tool_call",
      toolCallId: "call_ls",
      name: "Bash",
      input: { command: "ls", cwd: REPO },
      parentToolUseId: null,
    });
    expect(events).toContainEqual({
      type: "tool_result",
      toolCallId: "call_ls",
      output: "",
      isError: false,
      denied: true,
    });
  });

  it("turns an applied patch into a tool row and file_edit", () => {
    const call = events.find((e) => e.type === "tool_call" && e.toolCallId === "call_patch");
    expect(call).toMatchObject({ name: "ApplyPatch", input: { file_path: `${REPO}/README.md` } });
    expect(events).toContainEqual({
      type: "file_edit",
      toolCallId: "call_patch",
      path: `${REPO}/README.md`,
    });
  });

  it("maps the plan, usage, rate limits and the end of the turn", () => {
    const plans = events.filter((e) => e.type === "plan");
    expect(plans.at(-1)).toMatchObject({
      steps: [
        { text: "Read the README", status: "completed" },
        { text: "List the files", status: "completed" },
        { text: "Retitle the README", status: "completed" },
      ],
    });
    expect(plans[0]).toMatchObject({ steps: [{ status: "in_progress" }, {}, {}] });
    expect(events).toContainEqual({ type: "usage", inputTokens: 5120, outputTokens: 148 });
    expect(events.find((e) => e.type === "rate_limit")).toMatchObject({
      type: "rate_limit",
      status: "allowed",
      window: "5-hour",
      usedPercent: 12,
      resetsAt: 1_800_000_000_000,
    });
    expect(events.at(-1)).toEqual({
      type: "done",
      reason: "completed",
      checkpoint: expect.any(String),
    });
  });

  it("ignores other threads but keeps account-wide rate limits", () => {
    const other = normalize("turn-edit.jsonl", "someone-else");
    expect(other.map((e) => e.type)).toEqual(["rate_limit"]);
  });

  it("reports a usage limit once, as a limit and an error", () => {
    const limited = normalize("turn-limit.jsonl");
    expect(limited.filter((e) => e.type === "error")).toHaveLength(1);
    expect(limited.filter((e) => e.type === "rate_limit").at(-1)).toMatchObject({
      status: "limited",
      usedPercent: 100,
    });
    expect(limited.at(-1)).toEqual({ type: "done", reason: "failed" });
  });

  it("names windows from their length", () => {
    const week = rateLimit({
      primary: { usedPercent: 85, windowDurationMins: 10_080, resetsAt: null },
      secondary: null,
    });
    expect(week).toMatchObject({ status: "warning", window: "weekly", resetsAt: null });
  });
});
