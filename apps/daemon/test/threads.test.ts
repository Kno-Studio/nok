import type { AgentEvent, UnsequencedPush as ServerMessage, ThreadPush } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { createFakeAdapter } from "../src/adapters/fake.ts";
import { createThreadManager } from "../src/orchestrator/threads.ts";

const turn: AgentEvent[] = [
  { type: "session_started", provider: "claude", sessionId: "sess-1" },
  { type: "message", messageId: "m1", role: "assistant", text: "Done." },
  { type: "done", reason: "completed" },
];

function setup(adapter = createFakeAdapter(turn)) {
  const published: ServerMessage[] = [];
  let n = 0;
  const threads = createThreadManager({
    runTurn: adapter,
    publish: (msg) => published.push(msg),
    newId: () => `id${++n}`,
  });
  const settled = () =>
    new Promise<void>((resolve) => {
      const check = () =>
        published.some((m) => m.kind === "thread_status" && m.status !== "running")
          ? resolve()
          : setTimeout(check, 1);
      check();
    });
  return { threads, published, adapter, settled };
}

describe("thread manager", () => {
  it("runs a turn: running, the user's message, agent events, then idle", async () => {
    const { threads, published, settled } = setup();
    const threadId = threads.start("fix it", "sp_1");
    await settled();

    expect(published.map((m) => (m.kind === "event" ? m.event.type : m.kind))).toEqual([
      "thread_space",
      "thread_workspace",
      "thread_model",
      "thread_status",
      "message",
      "session_started",
      "message",
      "done",
      "thread_status",
    ]);
    expect(published[0]).toMatchObject({ threadId, spaceId: "sp_1" });
    expect(published[1]).toMatchObject({ threadId, mode: "local", repos: [] });
    expect(published[2]).toMatchObject({ threadId, model: "default" });
    expect(published[3]).toMatchObject({ threadId, status: "running" });
    expect(published[4]).toMatchObject({ event: { role: "user", text: "fix it" } });
    expect(published.at(-1)).toMatchObject({ status: "idle", turnStartedAt: null });
  });

  it("resumes the provider session on the next turn", async () => {
    const { threads, adapter, settled, published } = setup();
    const threadId = threads.start("first", "sp_1");
    await settled();
    published.length = 0;
    threads.send(threadId, "second");
    await settled();
    expect(adapter.inputs.map((i) => i.resumeSessionId)).toEqual([undefined, "sess-1"]);
  });

  it("runs each turn on the thread's model, switching between turns", async () => {
    const { threads, adapter, settled, published } = setup();
    const threadId = threads.start("first", "sp_1", "local", "sonnet");
    await settled();
    published.length = 0;
    threads.setModel(threadId, "haiku");
    threads.setModel(threadId, "haiku");
    expect(published).toEqual([{ kind: "thread_model", threadId, model: "haiku" }]);
    threads.send(threadId, "second");
    await settled();
    expect(adapter.inputs.map((i) => i.model)).toEqual(["sonnet", "haiku"]);
  });

  it("keeps the model across a restart", async () => {
    const first = setup();
    const threadId = first.threads.start("first", "sp_1", "local", "sonnet");
    await first.settled();
    first.threads.setModel(threadId, "opus");
    const history = first.published.map((m, i) => ({ ...m, seq: i + 1 })) as ThreadPush[];

    const second = setup();
    second.threads.restore(history);
    second.threads.send(threadId, "again");
    await second.settled();
    expect(second.adapter.inputs[0]?.model).toBe("opus");
  });

  it("refuses a second message while a turn runs, and interrupts on request", async () => {
    const adapter = createFakeAdapter([], { waitForAbort: true });
    const { threads, published, settled } = setup(adapter);
    const threadId = threads.start("long task", "sp_1");
    expect(() => threads.send(threadId, "again")).toThrow(/still working/);
    threads.interrupt(threadId);
    await settled();
    expect(published.at(-2)).toMatchObject({ event: { type: "done", reason: "interrupted" } });
    expect(published.at(-1)).toMatchObject({ status: "idle" });
  });

  it("marks the thread failed when the turn fails", async () => {
    const { threads, published, settled } = setup(
      createFakeAdapter([
        { type: "error", message: "nope" },
        { type: "done", reason: "failed" },
      ]),
    );
    threads.start("x", "sp_1");
    await settled();
    expect(published.at(-1)).toMatchObject({ status: "failed" });
  });

  it("rejects an unknown thread", () => {
    const { threads } = setup();
    expect(() => threads.send("missing", "hi")).toThrow(/No thread/);
  });
});
