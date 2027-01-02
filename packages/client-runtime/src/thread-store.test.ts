import type { AgentEvent, Approval, ThreadPush, UnsequencedPush } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { createdPulls } from "./pulls.ts";
import {
  applyPush,
  changeCount,
  emptyThreads,
  fromHeads,
  headOf,
  markRead,
  openQuestions,
  pendingApproval,
  planReady,
  readThread,
  replay,
  setChanges,
  type ThreadState,
  type ThreadsState,
  withTranscript,
} from "./thread-store.ts";

function sequencer() {
  let seq = 0;
  return (push: UnsequencedPush): ThreadPush => ({ ...push, seq: ++seq }) as ThreadPush;
}

function run(events: AgentEvent[], active: string | null = "t1"): ThreadsState {
  const stamp = sequencer();
  return events.reduce(
    (s, event) => applyPush(s, stamp({ kind: "event", threadId: "t1", event }), active),
    emptyThreads,
  );
}

const approval: Approval = {
  id: "ap_1",
  toolName: "Edit",
  input: { file_path: "a.ts" },
  toolCallId: "c1",
  requestedAt: 1,
  remember: [],
};

describe("thread store", () => {
  it("records the thread's space", () => {
    const stamp = sequencer();
    const state = applyPush(
      emptyThreads,
      stamp({ kind: "thread_space", threadId: "t1", spaceId: "sp_1" }),
      "t1",
    );
    expect(state.byId.t1?.spaceId).toBe("sp_1");
    expect(run([{ type: "done", reason: "completed" }]).byId.t1?.spaceId).toBeNull();
  });

  it("tracks the thread's model", () => {
    const stamp = sequencer();
    let state = applyPush(
      emptyThreads,
      stamp({ kind: "thread_space", threadId: "t1", spaceId: "s" }),
    );
    expect(state.byId.t1?.model).toBe("default");
    state = applyPush(state, stamp({ kind: "thread_model", threadId: "t1", model: "haiku" }));
    expect(state.byId.t1?.model).toBe("haiku");
  });

  it("tracks the thread's mode, repos, changes and last commit", () => {
    const stamp = sequencer();
    const pushes = [
      stamp({
        kind: "thread_workspace",
        threadId: "t1",
        mode: "worktree",
        repos: [{ name: "api", repoPath: "/r/api", path: "/w/api", branch: "nok/x-1" }],
      }),
      stamp({
        kind: "thread_changes",
        threadId: "t1",
        repos: [
          {
            name: "api",
            branch: "nok/x-1",
            files: [
              {
                path: "a.ts",
                status: "modified",
                additions: 1,
                deletions: 0,
                patch: "",
                byThread: true,
              },
            ],
          },
        ],
      }),
      stamp({
        kind: "thread_committed",
        threadId: "t1",
        commits: [{ repo: "api", sha: "a1b2c3d" }],
      }),
    ];
    const state = pushes.reduce((acc, p) => applyPush(acc, p, "t1"), emptyThreads);
    const thread = state.byId.t1;
    expect(thread?.mode).toBe("worktree");
    expect(thread?.repos[0]?.path).toBe("/w/api");
    expect(thread && changeCount(thread)).toBe(1);
    expect(thread?.lastCommit).toEqual([{ repo: "api", sha: "a1b2c3d" }]);
    expect(setChanges(state, "t1", []).byId.t1?.changes).toEqual([]);
  });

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
      { type: "message", messageId: "a1", role: "assistant", text: "Hello." },
    ]);
    expect(state.byId.t1?.items).toEqual([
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

  it("attaches changed files to the latest call with that id", () => {
    const call: AgentEvent = {
      type: "tool_call",
      toolCallId: "c1",
      name: "Bash",
      input: {},
      parentToolUseId: null,
    };
    const counts = { additions: 1, deletions: 0 };
    const items = run([
      call,
      { type: "message", messageId: "u2", role: "user", text: "again" },
      call,
      { type: "file_edit", toolCallId: "c1", path: "/r/a.ts", counts },
    ]).byId.t1?.items;
    expect(items?.[0]).not.toHaveProperty("calls.0.edits");
    expect(items?.[2]).toHaveProperty("calls.0.edits", [{ path: "/r/a.ts", counts }]);
  });

  it("keeps how long each turn took with the message that started it", () => {
    const stamp = sequencer();
    const say = (id: string): UnsequencedPush => ({
      kind: "event",
      threadId: "t1",
      event: { type: "message", messageId: id, role: "user", text: id },
    });
    const end = (workedMs: number): UnsequencedPush => ({
      kind: "thread_status",
      threadId: "t1",
      status: "idle",
      turnStartedAt: null,
      workedMs,
    });
    const state = [say("u1"), end(4_000), say("u2"), end(9_000)].reduce(
      (s, push) => applyPush(s, stamp(push), "t1"),
      emptyThreads,
    );
    expect(state.byId.t1?.items).toMatchObject([{ workedMs: 4_000 }, { workedMs: 9_000 }]);
  });

  it("marks tool calls that never reported back as stopped when the turn ends", () => {
    const state = run([
      { type: "tool_call", toolCallId: "c1", name: "Bash", input: {}, parentToolUseId: null },
      { type: "done", reason: "interrupted" },
    ]);
    const tools = state.byId.t1?.items[0];
    expect(tools?.kind === "tools" && tools.calls[0]?.result?.stopped).toBe(true);
  });

  it("marks a finished background thread unread, and clears it when opened", () => {
    const stamp = sequencer();
    const state = applyPush(
      emptyThreads,
      stamp({ kind: "thread_status", threadId: "t1", status: "idle", turnStartedAt: null }),
      "other",
    );
    expect(state.byId.t1?.unread).toBe(true);
    expect(markRead(state, "t1").byId.t1?.unread).toBe(false);
  });

  it("keeps turns apart even if a provider reuses message ids", () => {
    const state = run([
      { type: "message", messageId: "u1", role: "user", text: "one" },
      { type: "message", messageId: "a1", role: "assistant", text: "First." },
      { type: "message", messageId: "u2", role: "user", text: "two" },
      { type: "message_delta", messageId: "a1", text: "Second" },
    ]);
    expect(state.byId.t1?.items.map((i) => (i.kind === "assistant" ? i.text : i.kind))).toEqual([
      "user",
      "First.",
      "user",
      "Second",
    ]);
  });

  it("skips pushes it has already applied", () => {
    const push: ThreadPush = {
      kind: "event",
      seq: 5,
      threadId: "t1",
      event: { type: "message_delta", messageId: "a1", text: "Hi" },
    };
    const once = applyPush(emptyThreads, push);
    expect(applyPush(once, push)).toBe(once);
    expect(applyPush(once, { ...push, seq: 4 })).toBe(once);
  });
});

describe("approvals", () => {
  it("shows a pending approval until it is answered", () => {
    const stamp = sequencer();
    let state = applyPush(
      emptyThreads,
      stamp({ kind: "approval_requested", threadId: "t1", approval }),
      "t1",
    );
    state = applyPush(
      state,
      stamp({ kind: "thread_status", threadId: "t1", status: "waiting", turnStartedAt: 1 }),
      "t1",
    );
    const thread = state.byId.t1;
    expect(thread?.status).toBe("waiting");
    expect(thread && pendingApproval(thread)).toEqual(approval);
    expect(thread?.unread).toBe(false);

    state = applyPush(
      state,
      stamp({
        kind: "approval_resolved",
        threadId: "t1",
        approvalId: "ap_1",
        decision: "allow",
        by: "user",
      }),
      "t1",
    );
    expect(state.byId.t1 && pendingApproval(state.byId.t1)).toBeUndefined();
  });
});

describe("loading threads", () => {
  it("rebuilds threads from the daemon's log, with nothing unread", () => {
    const stamp = sequencer();
    const pushes = [
      stamp({ kind: "thread_status", threadId: "t1", status: "running", turnStartedAt: 1 }),
      stamp({
        kind: "event",
        threadId: "t1",
        event: { type: "message", messageId: "u1", role: "user", text: "Go" },
      }),
      stamp({ kind: "approval_requested", threadId: "t1", approval }),
      stamp({ kind: "thread_status", threadId: "t1", status: "waiting", turnStartedAt: 1 }),
      stamp({ kind: "thread_status", threadId: "t2", status: "idle", turnStartedAt: null }),
    ];
    const read = replay(pushes);
    expect(read.order).toEqual(["t2", "t1"]);
    expect(read.byId.t1?.title).toBe("Go");
    expect(read.byId.t1 && pendingApproval(read.byId.t1)?.id).toBe("ap_1");
    expect(read.byId.t2?.unread).toBe(false);

    const heads = read.order.map((id) => headOf(read.byId[id] as ThreadState));
    const listed = fromHeads(heads, {}, 5);
    expect(listed.order).toEqual(["t2", "t1"]);
    expect(listed.byId.t1).toMatchObject({ title: "Go", status: "waiting", items: [] });
    // A live push the list already covered is ignored.
    expect(applyPush(listed, pushes[4] as ThreadPush)).toBe(listed);

    const opened = withTranscript(listed, "t1", { pushes: pushes.slice(0, 4), seq: 5 });
    expect(opened.byId.t1).toEqual({ ...read.byId.t1, loadedTo: 5 });
    expect(opened.byId.t2).toBe(listed.byId.t2);
  });

  it("knows a thread's pull requests before its transcript", () => {
    const next = sequencer();
    const call = { toolCallId: "c1", name: "Bash", input: { command: "gh pr create" } };
    const output = "https://github.com/acme/shop-api/pull/7";
    const thread = readThread(
      [
        next({
          kind: "event",
          threadId: "t1",
          event: { type: "tool_call", ...call, parentToolUseId: null },
        }),
        next({
          kind: "event",
          threadId: "t1",
          event: { type: "tool_result", toolCallId: "c1", output, isError: false, denied: false },
        }),
      ],
      "t1",
    ) as ThreadState;
    const listed = fromHeads([headOf(thread)], {}, 2).byId.t1 as ThreadState;
    expect(createdPulls(listed)).toEqual([output]);
  });
});

describe("thread_agent", () => {
  it("records the agent, and a notice only for a switch", () => {
    let state = applyPush(emptyThreads, {
      kind: "thread_agent",
      seq: 1,
      threadId: "t1",
      agent: "claude",
      from: null,
    });
    expect(state.byId.t1?.items).toEqual([]);
    state = applyPush(state, {
      kind: "thread_agent",
      seq: 2,
      threadId: "t1",
      agent: "codex",
      from: "claude",
    });
    expect(state.byId.t1?.agent).toBe("codex");
    expect(state.byId.t1?.items.at(-1)).toMatchObject({
      kind: "switched",
      agent: "codex",
      from: "claude",
    });
  });

  it("keeps each agent's plan usage apart", () => {
    const next = sequencer();
    const limit = { status: "limited" as const, window: "5-hour", usedPercent: 100, resetsAt: 9 };
    const claude = applyPush(
      emptyThreads,
      next({ kind: "event", threadId: "t1", event: { type: "rate_limit", ...limit } }),
    );
    const codex = applyPush(
      claude,
      next({ kind: "thread_agent", threadId: "t1", agent: "codex", from: "claude" }),
    );
    const { status: _, ...window } = limit;
    expect(codex.usage).toEqual({ claude: [window] });
  });

  it("shows a choice made mid-turn at once, and the notice when the turn ends", () => {
    const next = sequencer();
    const status = (to: "running" | "idle") =>
      next({ kind: "thread_status", threadId: "t1", status: to, turnStartedAt: null });
    const limit = { status: "allowed" as const, window: "5-hour", usedPercent: 50, resetsAt: 9 };
    const working = [
      next({ kind: "thread_agent", threadId: "t1", agent: "claude", from: null }),
      status("running"),
      next({ kind: "thread_agent", threadId: "t1", agent: "codex", from: "claude" }),
      next({ kind: "event", threadId: "t1", event: { type: "rate_limit", ...limit } }),
    ].reduce((s, push) => applyPush(s, push), emptyThreads);
    expect(working.byId.t1).toMatchObject({ agent: "codex", items: [] });
    expect(Object.keys(working.usage)).toEqual(["claude"]);

    const after = applyPush(working, status("idle"));
    expect(after.byId.t1?.items).toMatchObject([
      { kind: "switched", agent: "codex", from: "claude" },
    ]);
  });

  it("shows no notice when the choice is taken back before the turn ends", () => {
    const next = sequencer();
    const state = [
      next({ kind: "thread_agent", threadId: "t1", agent: "claude", from: null }),
      next({ kind: "thread_status", threadId: "t1", status: "running", turnStartedAt: 1 }),
      next({ kind: "thread_agent", threadId: "t1", agent: "codex", from: "claude" }),
      next({ kind: "thread_agent", threadId: "t1", agent: "claude", from: "codex" }),
      next({ kind: "thread_status", threadId: "t1", status: "idle", turnStartedAt: null }),
    ].reduce((s, push) => applyPush(s, push), emptyThreads);
    expect(state.byId.t1?.items).toEqual([]);
  });

  it("keeps a limit window until the agent reports it again", () => {
    const next = sequencer();
    const report = (window: string, usedPercent: number) =>
      next({
        kind: "event",
        threadId: "t1",
        event: { type: "rate_limit", status: "allowed", window, usedPercent, resetsAt: 9 },
      });
    const state = [report("5-hour", 10), report("weekly", 40), report("5-hour", 20)].reduce(
      (s, push) => applyPush(s, push),
      emptyThreads,
    );
    expect(state.usage.claude?.map((w) => [w.window, w.usedPercent])).toEqual([
      ["weekly", 40],
      ["5-hour", 20],
    ]);
  });

  it("adds up a thread's tokens", () => {
    const next = sequencer();
    const used = (inputTokens: number, outputTokens: number) =>
      next({ kind: "event", threadId: "t1", event: { type: "usage", inputTokens, outputTokens } });
    const state = applyPush(applyPush(emptyThreads, used(100, 5)), used(200, 10));
    expect(state.byId.t1?.tokens).toEqual({ input: 300, output: 15 });
  });
});

describe("rewinding and forking", () => {
  const stamp = sequencer();
  const event = (e: AgentEvent) => stamp({ kind: "event", threadId: "t1", event: e });
  const said = (messageId: string, role: "user" | "assistant") =>
    event({ type: "message", messageId, role, text: messageId });
  const running = (turnStartedAt: number) =>
    stamp({ kind: "thread_status", threadId: "t1", status: "running", turnStartedAt });
  const plan = [{ text: "Read", status: "completed" as const }];
  const before = [
    running(10),
    said("u1", "user"),
    said("a1", "assistant"),
    running(20),
    said("u2", "user"),
    event({ type: "plan", toolCallId: "p", steps: [{ text: "Later", status: "pending" }] }),
    said("a2", "assistant"),
  ].reduce((s, push) => applyPush(s, push, "t1"), emptyThreads);
  const ids = (state: ThreadsState, id: string) => state.byId[id]?.items.map((it) => it.id);

  it("notes when each message was sent", () => {
    const sent = before.byId.t1?.items.flatMap((it) => (it.kind === "user" ? [it.at] : []));
    expect(sent).toEqual([10, 20]);
  });

  it("drops the message and everything after it", () => {
    const push = stamp({ kind: "thread_rewound", threadId: "t1", messageId: "u2", plan });
    const state = applyPush(before, push, "t1");
    expect(ids(state, "t1")).toEqual(["u1", "a1"]);
    expect(state.byId.t1?.plan).toEqual(plan);
  });

  it("starts the fork with what came before, and leaves the original", () => {
    const push = stamp({
      kind: "thread_forked",
      threadId: "t2",
      fromId: "t1",
      messageId: "u2",
      title: "Fork: u1",
      plan: null,
      at: 30,
    });
    const state = applyPush(before, push, "t1");
    expect(ids(state, "t2")).toEqual(["u1", "a1"]);
    expect(state.byId.t2).toMatchObject({ title: "Fork: u1", status: "idle", plan: null });
    expect(ids(state, "t1")).toEqual(ids(before, "t1"));
    expect(state.order).toEqual(["t2", "t1"]);
  });
});

describe("access", () => {
  const permission = (mode: "plan" | "auto_edit", planning?: boolean) =>
    applyPush(
      emptyThreads,
      sequencer()({ kind: "thread_permission", threadId: "t1", mode, planning }),
      "t1",
    ).byId.t1;

  it("keeps Plan apart from the mode, and reads threads saved with Plan as their mode", () => {
    expect(permission("auto_edit", true)).toMatchObject({
      permission: "auto_edit",
      planning: true,
    });
    expect(permission("plan")).toMatchObject({ permission: "supervised", planning: true });
  });
});

describe("answers", () => {
  const answered = (reply?: string) => {
    const stamp = sequencer();
    const asked = applyPush(
      emptyThreads,
      stamp({ kind: "approval_requested", threadId: "t1", approval }),
      "t1",
    );
    const push = stamp({
      kind: "approval_resolved",
      threadId: "t1",
      approvalId: "ap_1",
      decision: "deny",
      by: "user",
      reply,
    });
    return applyPush(asked, push, "t1").byId.t1?.items;
  };

  it("leave the user's words where the approval was, if there are any", () => {
    expect(answered("Use ls.")).toEqual([
      { kind: "reply", id: "ap_1", text: "Use ls.", declined: true },
    ]);
    expect(answered()).toEqual([]);
  });

  it("are due for the questions the last turn ended on, until the next message", () => {
    const questions = [
      { id: "q0", header: "", question: "Tea?", options: [], multiple: false, secret: false },
    ];
    const asked = run([
      { type: "message", messageId: "u1", role: "user", text: "go" },
      { type: "message", messageId: "a1", role: "assistant", text: "Tea?", questions },
    ]).byId.t1;
    if (!asked) throw new Error("no thread");
    expect(openQuestions({ ...asked, status: "running" })).toBeNull();
    expect(openQuestions({ ...asked, status: "idle" })).toBe(
      asked.items.find((it) => it.kind === "assistant")?.questions,
    );
    const next = { kind: "user" as const, id: "u2", text: "Yes", images: [], at: 1 };
    expect(openQuestions({ ...asked, status: "idle", items: [...asked.items, next] })).toBeNull();
  });
});

describe("planReady", () => {
  const plan = (planning: boolean): UnsequencedPush => ({
    kind: "thread_permission",
    threadId: "t1",
    mode: "auto",
    planning,
  });
  const turn = (
    messageId: string,
    reason: "completed" | "interrupted" = "completed",
  ): UnsequencedPush[] => [
    {
      kind: "event",
      threadId: "t1",
      event: { type: "message", messageId, role: "user", text: messageId },
    },
    {
      kind: "event",
      threadId: "t1",
      event: { type: "message", messageId: `a-${messageId}`, role: "assistant", text: "ok" },
    },
    { kind: "event", threadId: "t1", event: { type: "done", reason } },
    { kind: "thread_status", threadId: "t1", status: "idle", turnStartedAt: null },
  ];
  const ready = (...pushes: UnsequencedPush[]) => {
    const stamp = sequencer();
    const { t1 } = pushes.reduce((s, p) => applyPush(s, stamp(p), "t1"), emptyThreads).byId;
    return t1 && planReady(t1);
  };

  it("follows a turn that planned", () => {
    expect(ready(plan(true), ...turn("u1"))).toBe(true);
    expect(ready(plan(true), ...turn("u1"), plan(false))).toBe(false);
  });

  it("isn't offered for switching Plan on after a normal turn", () => {
    expect(ready(plan(false), ...turn("u1"), plan(true))).toBe(false);
    expect(ready(plan(false), ...turn("u1"), plan(true), ...turn("u2"))).toBe(true);
  });

  it("isn't offered for a plan that was stopped", () => {
    expect(ready(plan(true), ...turn("u1", "interrupted"))).toBe(false);
  });
});
