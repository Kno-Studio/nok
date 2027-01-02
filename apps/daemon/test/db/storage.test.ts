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
import { historyOf, pushesIn } from "../helpers/history.ts";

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
  threads.restore(log);
  const status = (threadId: string) =>
    pushesIn(log)
      .filter((p) => p.kind === "thread_status" && p.threadId === threadId)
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
    const id = first.threads.start("fix it", "sp_1");
    await first.until(() => first.status(id)?.status === "idle");
    const before = { pushes: pushesIn(first.log), seq: first.log.list().seq };

    const second = daemon(db);
    const after = { pushes: pushesIn(second.log), seq: second.log.list().seq };
    expect(after.pushes).toEqual(
      before.pushes.filter((p) => !(p.kind === "event" && p.event.type === "message_delta")),
    );
    expect(after.seq).toBeGreaterThanOrEqual(before.seq);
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
    const id = run.threads.start("fix it", "sp_1");
    await run.until(() => run.status(id)?.status === "idle");
    const stored = createEventStore(db).events([id]);
    expect(stored.some((p) => p.kind === "event" && p.event.type === "message_delta")).toBe(false);
    expect(stored.some((p) => p.kind === "event" && p.event.type === "message")).toBe(true);
  });

  it("continues the Claude session after a restart", async () => {
    const db = openDb(":memory:");
    const first = daemon(db);
    const id = first.threads.start("first", "sp_1");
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
    const id = first.threads.start("edit a.ts", "sp_1");
    await first.until(() => first.status(id)?.status === "running");
    // Fake an open approval, as if the turn were waiting on one when the daemon died.
    first.log.append({
      kind: "approval_requested",
      threadId: id,
      approval: {
        id: "ap_1",
        toolName: "Edit",
        input: {},
        toolCallId: null,
        requestedAt: 1,
        remember: [],
      },
    });

    const second = daemon(db);
    const tail = pushesIn(second.log).slice(-4);
    expect(tail).toMatchObject([
      { kind: "approval_resolved", approvalId: "ap_1", decision: "deny", by: "ended" },
      { kind: "event", event: { type: "error", message: RESTARTED_MESSAGE } },
      { kind: "event", event: { type: "done", reason: "failed" } },
      { kind: "thread_status", status: "failed", turnStartedAt: null },
    ]);
    // Recovery is saved too, so a third start has nothing left to fix.
    const third = daemon(db);
    expect(pushesIn(third.log)).toEqual(pushesIn(second.log));
    // The first run's turn is left hanging on purpose: that run is "dead".
  });

  it("creates the database file and its folder", () => {
    const path = join(mkdtempSync(join(tmpdir(), "nok-db-")), "nested", "nok.db");
    const db = openDb(path);
    expect(createEventStore(db).load().rows).toEqual([]);
  });
});

describe("threads in spaces", () => {
  it("records the thread's space, keeps it across a restart, and passes the space's repos", async () => {
    const db = openDb(":memory:");
    const repos = [{ name: "api", path: "/dev/api" }];
    const log = createPushLog(createEventStore(db));
    const adapter = createFakeAdapter([{ type: "done", reason: "completed" }]);
    const threads = createThreadManager({
      runTurn: adapter,
      publish: (p) => log.append(p),
      reposFor: (spaceId) => (spaceId === "sp_1" ? repos : []),
    });
    const id = threads.start("go", "sp_1");
    expect(pushesIn(log)[0]).toMatchObject({
      kind: "thread_space",
      threadId: id,
      spaceId: "sp_1",
    });
    await new Promise((r) => setTimeout(r, 5));
    expect(adapter.inputs[0]?.repos).toEqual(repos);

    const again = createFakeAdapter([{ type: "done", reason: "completed" }]);
    const restarted = createThreadManager({
      runTurn: again,
      publish: () => {},
      reposFor: (spaceId) => (spaceId === "sp_1" ? repos : []),
    });
    restarted.restore(createPushLog(createEventStore(db)));
    restarted.send(id, "more");
    await new Promise((r) => setTimeout(r, 5));
    expect(again.inputs[0]?.repos).toEqual(repos);
  });

  it("gives threads from before spaces to the first space, once", () => {
    const pushes: string[] = [];
    const threads = createThreadManager({
      runTurn: createFakeAdapter([]),
      publish: (p) =>
        pushes.push(p.kind === "thread_space" ? `${p.threadId}>${p.spaceId}` : p.kind),
    });
    threads.restore(
      historyOf([
        { kind: "thread_status", seq: 1, threadId: "th_old", status: "idle", turnStartedAt: null },
      ]),
    );
    threads.adopt("sp_1");
    threads.adopt("sp_2");
    expect(pushes).toEqual(["th_old>sp_1"]);
  });

  it("fails the turn when its space was removed", async () => {
    const pushes: ThreadPush[] = [];
    let seq = 0;
    const threads = createThreadManager({
      runTurn: createFakeAdapter([]),
      publish: (p) => pushes.push({ ...p, seq: ++seq } as ThreadPush),
      reposFor: () => {
        throw new Error("That space was removed.");
      },
    });
    threads.start("go", "sp_gone");
    await new Promise((r) => setTimeout(r, 5));
    expect(pushes.at(-1)).toMatchObject({ kind: "thread_status", status: "failed" });
    expect(pushes.some((p) => p.kind === "event" && p.event.type === "error")).toBe(true);
  });

  it("skips an event another version saved, without reusing its number", () => {
    const db = openDb(":memory:");
    const store = createEventStore(db);
    const event = (type: string) =>
      ({ kind: "event", threadId: "th_1", event: { type, message: "x" } }) as never as ThreadPush;
    store.append({ ...event("error"), seq: 1 });
    store.append({ ...event("from_the_future"), seq: 2 });
    const log = createPushLog(createEventStore(db));
    expect(pushesIn(log).map((p) => p.seq)).toEqual([1]);
    expect(log.append(event("error"))?.seq).toBe(3);
  });
});
