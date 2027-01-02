import type { AgentEvent, UnsequencedPush } from "@nok/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RunTurn, TurnInput } from "../../src/adapters/types.ts";
import { createEventStore } from "../../src/db/event-store.ts";
import { type Db, openDb } from "../../src/db/open.ts";
import { threadHeads } from "../../src/db/schema.ts";
import { createPushLog } from "../../src/orchestrator/push-log.ts";
import { createThreadManager, RESTARTED_MESSAGE } from "../../src/orchestrator/threads.ts";

let db: Db;
beforeEach(() => {
  db = openDb(":memory:");
});
afterEach(() => vi.useRealTimers());

let ids = 0;
/** One daemon run over `db`, noting which threads' events it reads. */
function run() {
  const store = createEventStore(db);
  const read = vi.spyOn(store, "events");
  const inputs: TurnInput[] = [];
  const runTurn: RunTurn = async function* (input) {
    inputs.push(input);
    const n = ++ids;
    yield { type: "session_started", provider: "claude", sessionId: `s${n}` };
    const limit = { window: "weekly", usedPercent: n, resetsAt: 9 };
    yield { type: "rate_limit", status: "allowed", ...limit };
    yield { type: "usage", inputTokens: 10, outputTokens: 5 } as AgentEvent;
    if (input.prompt.endsWith("help")) {
      const child = input.startSubagent?.({ toolCallId: "c1", title: "Helper", prompt: "look" });
      child?.push({ type: "file_edit", toolCallId: "e1", path: "/dev/shop-api/a.ts" });
      child?.push({ type: "done", reason: "completed" });
    }
    if (input.prompt === "hang") await new Promise(() => {});
    yield { type: "message", messageId: `a${n}`, role: "assistant", text: `Answer ${n}` };
    yield { type: "done", reason: "completed" };
  };
  const log = createPushLog(store);
  const threads = createThreadManager({
    runTurn,
    publish: (p) => log.append(p),
    newId: () => `id${++ids}`,
  });
  threads.restore(log);
  const head = (id: string) => log.list().threads.find((t) => t.id === id);
  const settled = (id: string, status = "idle") =>
    vi.waitFor(() => expect(head(id)?.status).toBe(status));
  const ask = async (prompt: string) => {
    const id = threads.start(prompt, "sp_1");
    await settled(id);
    return id;
  };
  const questions = (id: string) =>
    log
      .thread(id)
      .pushes.flatMap((p) =>
        p.kind === "event" && p.event.type === "message" && p.event.role === "user"
          ? [p.event.messageId]
          : [],
      );
  return { log, threads, read, inputs, head, settled, ask, questions };
}

describe("starting with saved threads", () => {
  it("lists them without reading any events", async () => {
    const first = run();
    const a = await first.ask("Fix the header\nIt's too tall");
    await first.ask("Add a footer");
    first.threads.rename(a, "Header");

    const again = run();
    expect(again.log.list().threads).toEqual(first.log.list().threads);
    expect(again.log.list().threads.map((t) => t.title)).toEqual(["Add a footer", "Header"]);
    expect(again.head(a)?.tokens).toEqual({ input: 10, output: 5 });
    expect(again.log.list().usage).toEqual(first.log.list().usage);
    expect(again.read).not.toHaveBeenCalled();
  });

  it("reads only the thread that's used", async () => {
    const first = run();
    const a = await first.ask("Fix the header");
    await first.ask("Add a footer");

    const again = run();
    again.threads.send(a, "Shorter");
    await again.settled(a);
    expect(again.inputs[0]?.resumeSessionId).toBeDefined();
    const ids = again.read.mock.calls.flatMap(([asked]) => [...asked]);
    expect(new Set(ids)).toEqual(new Set([a]));
  });

  it("works the list out again when it's missing or behind", async () => {
    const first = run();
    const a = await first.ask("Fix the header and help");
    const fork = first.threads.fork(a, first.questions(a)[0] as string);
    const list = first.log.list().threads;

    db.delete(threadHeads).run();
    expect(run().log.list().threads).toEqual(list);

    // An older version saves events only.
    const push = { kind: "thread_renamed", threadId: fork, title: "Old" } satisfies UnsequencedPush;
    createEventStore(db).append({ ...push, seq: 5_000 });
    const again = run();
    expect(again.head(fork)?.title).toBe("Old");
    expect(again.log.list().threads.length).toBe(list.length);
    expect(run().read).not.toHaveBeenCalled();
  });

  it("knows the sessions of threads it hasn't read", async () => {
    const first = run();
    const a = await first.ask("Fix the header");
    const pushes = first.log.thread(a).pushes;
    const session = pushes.flatMap((p) =>
      p.kind === "event" && p.event.type === "session_started" ? [p.event.sessionId] : [],
    )[0] as string;
    const again = run();
    expect(again.threads.hasSession(session)).toBe(true);
    expect(again.threads.hasSession("other")).toBe(false);
    expect(again.read).not.toHaveBeenCalled();
  });

  it("sends a message scheduled before the restart", async () => {
    const first = run();
    const a = await first.ask("Fix the header");
    first.threads.schedule(a, "Go on", Date.now() + 60_000);
    const text = (r: ReturnType<typeof run>) => JSON.stringify(r.log.thread(a).pushes);

    vi.useFakeTimers({ toFake: ["setTimeout"], now: Date.now() });
    const again = run();
    expect(again.head(a)?.scheduled?.prompt).toBe("Go on");
    vi.advanceTimersByTime(61_000);
    vi.useRealTimers();
    await vi.waitFor(() => expect(again.inputs).toHaveLength(1));
    await again.settled(a);
    expect(text(again)).toContain("Go on");
    first.threads.unschedule(a);
  });

  it("ends what was running, and leaves the rest unread", async () => {
    const first = run();
    const idle = await first.ask("Fix the header");
    const busy = first.threads.start("hang", "sp_1");
    await vi.waitFor(() => expect(first.log.thread(busy).pushes.length).toBeGreaterThan(8));

    const again = run();
    expect(again.head(busy)?.status).toBe("failed");
    expect(JSON.stringify(again.log.thread(busy).pushes)).toContain(RESTARTED_MESSAGE);
    const ids = again.read.mock.calls.flatMap(([asked]) => [...asked]);
    expect(ids).not.toContain(idle);
  });

  it("continues a fork and remembers what a sub-thread edited", async () => {
    const first = run();
    const a = await first.ask("Please help");
    first.threads.send(a, "More");
    await first.settled(a);
    const fork = first.threads.fork(a, first.questions(a)[1] as string);

    const again = run();
    again.threads.send(fork, "Something else");
    await vi.waitFor(() => expect(again.inputs).toHaveLength(1));
    expect(again.inputs[0]?.prompt).toContain("User: Please help");
    expect(again.inputs[0]?.prompt).toContain("/dev/shop-api/a.ts");
    await again.settled(fork);

    const child = again.log.list().threads.find((t) => t.parent)?.id as string;
    expect(() => again.threads.send(child, "hi")).toThrow(/main thread/);
    again.threads.delete(a);
    expect(again.log.list().threads.map((t) => t.id)).toEqual([fork]);
    expect(
      run()
        .log.list()
        .threads.map((t) => t.id),
    ).toEqual([fork]);
  });
});
