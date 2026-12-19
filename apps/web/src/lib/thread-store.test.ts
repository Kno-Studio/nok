import type { AgentEvent } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { applyPush, emptyThreads, markRead, type ThreadsState } from "./thread-store";

const ev = (event: AgentEvent) => ({ kind: "event" as const, threadId: "t1", event });

function run(events: AgentEvent[], active: string | null = "t1"): ThreadsState {
  return events.reduce((s, e) => applyPush(s, ev(e), active), emptyThreads);
}

describe("thread store", () => {
  it("titles the thread from the first user message", () => {
    const state = run([
      { type: "message", messageId: "u1", role: "user", text: "Fix login\nmore detail" },
    ]);
    expect(state.byId.t1?.title).toBe("Fix login");
    expect(state.order).toEqual(["t1"]);
  });

  it("streams deltas into one assistant item and settles on the final message", () => {
    const state = run([
      { type: "message_delta", messageId: "a1", text: "Hel" },
      { type: "message_delta", messageId: "a1", text: "lo" },
    ]);
    expect(state.byId.t1?.items).toEqual([
      { kind: "assistant", id: "a1", text: "Hello", streaming: true },
    ]);
    const done = applyPush(
      state,
      ev({ type: "message", messageId: "a1", role: "assistant", text: "Hello." }),
    );
    expect(done.byId.t1?.items).toEqual([
      { kind: "assistant", id: "a1", text: "Hello.", streaming: false },
    ]);
  });

  it("groups consecutive tool calls and attaches results", () => {
    const state = run([
      { type: "tool_call", toolCallId: "c1", name: "Read", input: {}, parentToolUseId: null },
      { type: "tool_call", toolCallId: "c2", name: "Edit", input: {}, parentToolUseId: null },
      { type: "tool_result", toolCallId: "c2", output: "no", isError: true, denied: true },
      { type: "message_delta", messageId: "a1", text: "Done" },
      { type: "tool_call", toolCallId: "c3", name: "Bash", input: {}, parentToolUseId: null },
    ]);
    const items = state.byId.t1?.items ?? [];
    expect(items.map((i) => i.kind)).toEqual(["tools", "assistant", "tools"]);
    const first = items[0];
    expect(first?.kind === "tools" && first.calls[1]?.result?.denied).toBe(true);
  });

  it("marks a finished background thread unread, and clears it when opened", () => {
    const state = applyPush(
      emptyThreads,
      { kind: "thread_status", threadId: "t1", status: "idle", turnStartedAt: null },
      "other",
    );
    expect(state.byId.t1?.unread).toBe(true);
    expect(markRead(state, "t1").byId.t1?.unread).toBe(false);
  });
});
