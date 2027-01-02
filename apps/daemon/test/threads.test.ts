import type { AgentEvent, UnsequencedPush as ServerMessage, ThreadPush } from "@nok/contracts";
import { describe, expect, it, vi } from "vitest";
import { createFakeAdapter } from "../src/adapters/fake.ts";
import { createThreadManager } from "../src/orchestrator/threads.ts";
import { historyOf } from "./helpers/history.ts";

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
      "thread_agent",
      "thread_model",
      "thread_permission",
      "thread_status",
      "message",
      "session_started",
      "message",
      "done",
      "thread_status",
    ]);
    expect(published[0]).toMatchObject({ threadId, spaceId: "sp_1" });
    expect(published[1]).toMatchObject({ threadId, mode: "local", repos: [] });
    expect(published[2]).toMatchObject({ threadId, agent: "claude", from: null });
    expect(published[3]).toMatchObject({ threadId, model: "default" });
    expect(published[4]).toMatchObject({ threadId, mode: "supervised" });
    expect(published[5]).toMatchObject({ threadId, status: "running" });
    expect(published[6]).toMatchObject({ event: { role: "user", text: "fix it" } });
    expect(published.at(-1)).toMatchObject({ status: "idle", turnStartedAt: null });
  });

  it("sends images with the prompt and shows them on the user's message", async () => {
    const adapter = createFakeAdapter(turn);
    const published: ServerMessage[] = [];
    const threads = createThreadManager({
      runTurn: adapter,
      publish: (m) => published.push(m),
      locateImage: (id) => ({ path: `/att/${id}`, mime: "image/png" }),
    });
    const id = `${"c".repeat(32)}.png`;
    threads.start("", "sp_1", "local", "default", undefined, "claude", "supervised", [id]);
    await vi.waitFor(() => expect(adapter.inputs).toHaveLength(1));
    expect(adapter.inputs[0]?.images).toEqual([{ path: `/att/${id}`, mime: "image/png" }]);
    expect(published.find((m) => m.kind === "event")).toMatchObject({
      event: { role: "user", text: "", images: [id] },
    });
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

  it("runs each turn at the thread's effort, also after a restart", async () => {
    const first = setup();
    const threadId = first.threads.start("first", "sp_1");
    await first.settled();
    first.threads.setEffort(threadId, "high");
    first.threads.send(threadId, "second");
    await vi.waitFor(() => expect(first.adapter.inputs).toHaveLength(2));
    await first.settled();
    expect(first.adapter.inputs.map((i) => i.effort)).toEqual([undefined, "high"]);
    const history = first.published.map((m, i) => ({ ...m, seq: i + 1 })) as ThreadPush[];

    const second = setup();
    second.threads.restore(historyOf(history));
    second.threads.send(threadId, "third");
    await second.settled();
    second.threads.setEffort(threadId, null);
    second.threads.send(threadId, "fourth");
    await vi.waitFor(() => expect(second.adapter.inputs).toHaveLength(2));
    expect(second.adapter.inputs.map((i) => i.effort)).toEqual(["high", undefined]);
  });

  it("keeps the model across a restart", async () => {
    const first = setup();
    const threadId = first.threads.start("first", "sp_1", "local", "sonnet");
    await first.settled();
    first.threads.setModel(threadId, "opus");
    const history = first.published.map((m, i) => ({ ...m, seq: i + 1 })) as ThreadPush[];

    const second = setup();
    second.threads.restore(historyOf(history));
    second.threads.send(threadId, "again");
    await second.settled();
    expect(second.adapter.inputs[0]?.model).toBe("opus");
  });

  it("continues a Claude Code session in the folder it ran in", async () => {
    const adapter = createFakeAdapter(turn);
    const published: ServerMessage[] = [];
    const threads = createThreadManager({
      runTurn: adapter,
      publish: (msg) => published.push(msg),
      reposFor: () => [
        { name: "shop-api", path: "/dev/shop-api" },
        { name: "shop-web", path: "/dev/shop-web" },
      ],
      newId: () => "r1",
    });
    const resume = {
      agent: "claude" as const,
      sessionId: "old-1",
      cwd: "/dev/shop-web/app",
      title: "Checkout",
      updatedAt: 5,
    };
    const threadId = threads.start("go on", "sp_1", "worktree", "default", resume);
    await vi.waitFor(() => expect(adapter.inputs).toHaveLength(1));
    expect(adapter.inputs[0]).toMatchObject({ resumeSessionId: "old-1" });
    expect(adapter.inputs[0]?.repos.map((r) => r.name)).toEqual(["shop-web", "shop-api"]);
    expect(published).toContainEqual({ kind: "thread_resumed", threadId, ...resume });
    expect(published).toContainEqual(
      expect.objectContaining({ kind: "thread_workspace", mode: "local" }),
    );
  });

  it("pauses at a usage limit, then resumes on schedule", async () => {
    const limited = createFakeAdapter([
      { type: "rate_limit", status: "limited", window: "5-hour", usedPercent: 100, resetsAt: 50 },
      { type: "error", message: "Claude usage limit reached." },
      { type: "done", reason: "failed" },
    ]);
    const { threads, published, settled } = setup(limited);
    const threadId = threads.start("big job", "sp_1");
    await settled();
    expect(published.at(-1)).toMatchObject({ kind: "thread_status", status: "paused" });
    expect(published.some((m) => m.kind === "event" && m.event.type === "error")).toBe(false);

    vi.useFakeTimers();
    try {
      threads.schedule(threadId, "Continue.", Date.now() + 1_000);
      expect(published.at(-1)).toMatchObject({ kind: "thread_scheduled", prompt: "Continue." });
      await vi.advanceTimersByTimeAsync(1_000);
    } finally {
      vi.useRealTimers();
    }
    expect(limited.inputs.map((i) => i.prompt)).toEqual(["big job", "Continue."]);
  });

  it("stops a paused thread when its schedule is cancelled", async () => {
    const limited = createFakeAdapter([
      { type: "rate_limit", status: "limited", window: null, usedPercent: null, resetsAt: null },
      { type: "done", reason: "failed" },
    ]);
    const { threads, published, settled } = setup(limited);
    const threadId = threads.start("big job", "sp_1");
    await settled();
    threads.schedule(threadId, "Continue.", Date.now() + 60_000);
    threads.unschedule(threadId);
    expect(published.slice(-2)).toMatchObject([
      { kind: "thread_scheduled", at: null },
      { kind: "thread_status", status: "idle" },
    ]);
  });

  it("renames and deletes threads, and a restart remembers both", async () => {
    const { threads, published } = setup();
    const kept = threads.start("keep me", "sp_1");
    const dropped = threads.start("drop me", "sp_1");
    await vi.waitFor(() =>
      expect(
        published.filter((m) => m.kind === "thread_status" && m.status === "idle"),
      ).toHaveLength(2),
    );
    threads.rename(kept, "Renamed");
    threads.delete(dropped);
    expect(() => threads.send(dropped, "x")).toThrow(/No thread/);

    const restarted = setup();
    restarted.threads.restore(
      historyOf(published.map((m, i) => ({ ...m, seq: i + 1 })) as ThreadPush[]),
    );
    expect(() => restarted.threads.send(dropped, "x")).toThrow(/No thread/);
    restarted.threads.send(kept, "again");
    await restarted.settled();
    expect(restarted.adapter.inputs[0]?.prompt).toBe("again");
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
