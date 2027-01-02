import type { AgentEvent, UnsequencedPush as ThreadPush } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import type { ApprovalDecision, RunTurn } from "../src/adapters/types.ts";
import { createEventStore } from "../src/db/event-store.ts";
import { openDb } from "../src/db/open.ts";
import { createPushLog } from "../src/orchestrator/push-log.ts";
import { createThreadManager } from "../src/orchestrator/threads.ts";

/** A turn that asks to edit a file, then reports what it was told. */
function editTurn(decisions: ApprovalDecision[]): RunTurn {
  return async function* ({ requestApproval, signal }) {
    yield {
      type: "tool_call",
      toolCallId: "c1",
      name: "Edit",
      input: { file_path: "a.ts" },
      parentToolUseId: null,
    };
    const decision = (await requestApproval?.({
      toolName: "Edit",
      input: { file_path: "a.ts" },
      toolCallId: "c1",
    })) ?? {
      allow: false,
    };
    decisions.push(decision);
    if (signal?.aborted) {
      yield { type: "done", reason: "interrupted" } satisfies AgentEvent;
      return;
    }
    yield {
      type: "tool_result",
      toolCallId: "c1",
      output: decision.allow ? "ok" : (decision.message ?? ""),
      isError: !decision.allow,
      denied: !decision.allow,
    };
    yield { type: "done", reason: "completed" };
  };
}

function setup(runTurn: RunTurn) {
  const pushes: ThreadPush[] = [];
  let n = 0;
  const threads = createThreadManager({
    runTurn,
    publish: (p) => pushes.push(p),
    newId: () => `${++n}`,
    now: () => 1000,
  });
  const waitFor = (pred: (p: ThreadPush) => boolean) =>
    new Promise<ThreadPush>((resolve) => {
      const check = () => {
        const hit = pushes.find(pred);
        if (hit) resolve(hit);
        else setTimeout(check, 1);
      };
      check();
    });
  const requested = () =>
    waitFor((p) => p.kind === "approval_requested") as Promise<
      Extract<ThreadPush, { kind: "approval_requested" }>
    >;
  const settled = () =>
    waitFor((p) => p.kind === "thread_status" && (p.status === "idle" || p.status === "failed"));
  const statuses = () => pushes.flatMap((p) => (p.kind === "thread_status" ? [p.status] : []));
  return { threads, pushes, requested, settled, statuses };
}

describe("approvals", () => {
  it("pauses the turn as waiting, then continues when allowed", async () => {
    const decisions: ApprovalDecision[] = [];
    const { threads, requested, settled, statuses, pushes } = setup(editTurn(decisions));
    const threadId = threads.start("edit a.ts", "sp_1");
    const { approval } = await requested();
    expect(approval).toMatchObject({ toolName: "Edit", toolCallId: "c1", requestedAt: 1000 });
    expect(statuses()).toEqual(["running", "waiting"]);

    threads.approve(threadId, approval.id, { decision: "allow" });
    await settled();
    expect(decisions).toEqual([{ allow: true }]);
    expect(statuses()).toEqual(["running", "waiting", "running", "idle"]);
    expect(pushes).toContainEqual({
      kind: "approval_resolved",
      threadId,
      approvalId: approval.id,
      decision: "allow",
      by: "user",
    });
    // The waiting status keeps the turn's start time, so the header timer doesn't reset.
    const waiting = pushes.find((p) => p.kind === "thread_status" && p.status === "waiting");
    expect(waiting).toMatchObject({ turnStartedAt: 1000 });
  });

  it("tells the agent the user denied it", async () => {
    const decisions: ApprovalDecision[] = [];
    const { threads, requested, settled } = setup(editTurn(decisions));
    const threadId = threads.start("edit a.ts", "sp_1");
    const { approval } = await requested();
    threads.approve(threadId, approval.id, { decision: "deny" });
    await settled();
    expect(decisions).toEqual([{ allow: false, message: "The user denied this action." }]);
  });

  it("refuses a second answer and an unknown approval", async () => {
    const { threads, requested, settled } = setup(editTurn([]));
    const threadId = threads.start("edit a.ts", "sp_1");
    const { approval } = await requested();
    threads.approve(threadId, approval.id, { decision: "allow" });
    expect(() => threads.approve(threadId, approval.id, { decision: "deny" })).toThrow(
      /already answered/,
    );
    expect(() => threads.approve(threadId, "ap_nope", { decision: "allow" })).toThrow(
      /already answered/,
    );
    await settled();
  });

  it("denies pending approvals when the user presses Stop", async () => {
    const decisions: ApprovalDecision[] = [];
    const { threads, requested, settled, pushes } = setup(editTurn(decisions));
    const threadId = threads.start("edit a.ts", "sp_1");
    const { approval } = await requested();
    threads.interrupt(threadId);
    await settled();
    expect(decisions).toEqual([{ allow: false, message: "The user stopped the turn." }]);
    expect(pushes).toContainEqual(
      expect.objectContaining({
        kind: "approval_resolved",
        approvalId: approval.id,
        by: "stopped",
      }),
    );
  });

  it("denies approvals still pending when the turn ends", async () => {
    let decision: ApprovalDecision | undefined;
    const runTurn: RunTurn = async function* ({ requestApproval }) {
      void requestApproval?.({ toolName: "Bash", input: {}, toolCallId: null }).then((d) => {
        decision = d;
      });
      yield { type: "done", reason: "completed" } satisfies AgentEvent;
    };
    const { threads, settled, pushes } = setup(runTurn);
    threads.start("go", "sp_1");
    await settled();
    await Promise.resolve();
    expect(decision).toEqual({ allow: false, message: "The turn ended before the user answered." });
    expect(pushes).toContainEqual(
      expect.objectContaining({ kind: "approval_resolved", by: "ended" }),
    );
  });

  it("is busy while waiting on an approval", async () => {
    const { threads, requested } = setup(editTurn([]));
    const threadId = threads.start("edit a.ts", "sp_1");
    await requested();
    expect(() => threads.send(threadId, "and another thing")).toThrow(/still working/);
    threads.interrupt(threadId);
  });
});

describe("push log", () => {
  it("keeps pushes in order and drops deltas once their message lands", () => {
    const log = createPushLog(createEventStore(openDb(":memory:")));
    const ev = (event: AgentEvent): ThreadPush => ({ kind: "event", threadId: "t", event });
    log.append(ev({ type: "message_delta", messageId: "m1", text: "Hi" }));
    log.append(ev({ type: "message_delta", messageId: "m2", text: "x" }));
    log.append(ev({ type: "message", messageId: "m1", role: "assistant", text: "Hi." }));
    expect(log.list().seq).toBe(3);
    expect(
      log
        .thread("t")
        .pushes.map((p) =>
          p.kind === "event"
            ? `${p.event.type}:${"messageId" in p.event ? p.event.messageId : ""}`
            : p.kind,
        ),
    ).toEqual(["message_delta:m2", "message:m1"]);
  });
});
