import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentEvent, ThreadPush } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { createFakeAdapter } from "../../src/adapters/fake.ts";
import { createEventStore } from "../../src/db/event-store.ts";
import { openDb } from "../../src/db/open.ts";
import { threads as threadsTable } from "../../src/db/schema.ts";
import { createPushLog } from "../../src/orchestrator/push-log.ts";
import { createThreadManager, RESTARTED_MESSAGE } from "../../src/orchestrator/threads.ts";

const turn: AgentEvent[] = [
  { type: "session_started", provider: "claude", sessionId: "sess-1" },
  { type: "message_delta", messageId: "m1", text: "Do" },
  { type: "message", messageId: "m1", role: "assistant", text: "Done." },
  { type: "done", reason: "completed" },
];

/** One daemon run over a database: a log, a thread manager, and a way to wait for a status. */
function daemon(db: ReturnType<typeof openDb>, adapter = createFakeAdapter(turn)) {
  const log = createPushLog(createEventStore(db));
  let n = 0;
  const threads = createThreadManager({
    runTurn: adapter,
    publish: (p) => log.append(p),
    newId: () => `${Date.now().toString(36)}${++n}`,
  });
  threads.restore(log.snapshot().pushes);
  const status = (threadId: string) =>
    log
      .snapshot()
      .pushes.filter((p) => p.kind === "thread_status" && p.threadId === threadId)
      .at(-1) as Extract<ThreadPush, { kind: "thread_status" }> | undefined;
  const until = (check: () => boolean) =>
    new Promise<void>((resolve) => {
      const tick = () => (check() ? resolve() : setTimeout(tick, 1));
      tick();
    });
  return { log, threads, adapter, status, until };
}

describe("storage", () => {
  it("keeps every thread and its transcript across a restart", async () => {
    const db = openDb(":memory:");
    const first = daemon(db);
    const id = first.threads.start("fix it");
    await first.until(() => first.status(id)?.status === "idle");
    const before = first.log.snapshot();

    const second = daemon(db);
    const after = second.log.snapshot();
    expect(after.pushes).toEqual(
      before.pushes.filter((p) => !(p.kind === "event" && p.event.type === "message_delta")),
    );
    expect(after.seq).toBe(before.seq);
    expect(
      db
        .select()
        .from(threadsTable)
        .all()
        .map((t) => t.id),
    ).toEqual([id]);
  });

  it("never stores streaming deltas", async () => {
    const db = openDb(":memory:");
    const run = daemon(db);
    const id = run.threads.start("fix it");
    await run.until(() => run.status(id)?.status === "idle");
    const stored = createEventStore(db).load();
    expect(stored.some((p) => p.kind === "event" && p.event.type === "message_delta")).toBe(false);
    expect(stored.some((p) => p.kind === "event" && p.event.type === "message")).toBe(true);
  });

  it("continues the Claude session after a restart", async () => {
    const db = openDb(":memory:");
    const first = daemon(db);
    const id = first.threads.start("first");
    await first.until(() => first.status(id)?.status === "idle");

    const second = daemon(db);
    second.threads.send(id, "second");
    await second.until(() => second.adapter.inputs.length === 1);
    expect(second.adapter.inputs[0]?.resumeSessionId).toBe("sess-1");
  });

  it("loads a thread that was mid-turn as failed, with its approvals ended", async () => {
    const db = openDb(":memory:");
    const hanging = createFakeAdapter([], { waitForAbort: true });
    const first = daemon(db, hanging);
    const id = first.threads.start("edit a.ts");
    await first.until(() => first.status(id)?.status === "running");
    // Fake an open approval, as if the turn were waiting on one when the daemon died.
    first.log.append({
      kind: "approval_requested",
      threadId: id,
      approval: { id: "ap_1", toolName: "Edit", input: {}, toolCallId: null, requestedAt: 1 },
    });

    const second = daemon(db);
    const tail = second.log.snapshot().pushes.slice(-4);
    expect(tail).toMatchObject([
      { kind: "approval_resolved", approvalId: "ap_1", decision: "deny", by: "ended" },
      { kind: "event", event: { type: "error", message: RESTARTED_MESSAGE } },
      { kind: "event", event: { type: "done", reason: "failed" } },
      { kind: "thread_status", status: "failed", turnStartedAt: null },
    ]);
    // Recovery is saved too, so a third start has nothing left to fix.
    const third = daemon(db);
    expect(third.log.snapshot().seq).toBe(second.log.snapshot().seq);
    // The first run's turn is left hanging on purpose: that run is "dead".
  });

  it("creates the database file and its folder", () => {
    const path = join(mkdtempSync(join(tmpdir(), "nok-db-")), "nested", "nok.db");
    const db = openDb(path);
    expect(createEventStore(db).load()).toEqual([]);
  });
});
