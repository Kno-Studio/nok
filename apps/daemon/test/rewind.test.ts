import type { AgentEvent, ThreadPush, UnsequencedPush } from "@nok/contracts";
import { describe, expect, it, vi } from "vitest";
import type { RunTurn, TurnInput } from "../src/adapters/types.ts";
import { createThreadManager } from "../src/orchestrator/threads.ts";
import { historyOf } from "./helpers/history.ts";

interface Options {
  history?: ThreadPush[];
  /** Agents that can't say where a turn ended. */
  noCheckpoints?: boolean;
}

/** An agent whose sessions are s1, s2… and whose replies are r1, r2… */
function setUp({ history = [], noCheckpoints = false }: Options = {}) {
  const published: UnsequencedPush[] = [];
  const inputs: TurnInput[] = [];
  let sessions = history.length;
  let failNext = false;
  const runTurn: RunTurn = async function* (input) {
    inputs.push(input);
    const turn = inputs.length;
    if (failNext) {
      failNext = false;
      yield { type: "done", reason: "failed" };
      return;
    }
    if (!input.resumeSessionId || input.branchAt) {
      yield { type: "session_started", provider: "claude", sessionId: `s${++sessions}` };
    }
    if (input.prompt.endsWith("delegate")) {
      const child = input.startSubagent?.({ toolCallId: "c1", title: "Helper", prompt: "help" });
      child?.push({ type: "done", reason: "completed" });
    }
    if (input.prompt.endsWith("wait")) {
      await new Promise((resolve) => input.signal?.addEventListener("abort", resolve));
      yield { type: "done", reason: "interrupted" };
      return;
    }
    yield { type: "message", messageId: `r${turn}`, role: "assistant", text: `reply ${turn}` };
    const done: AgentEvent = { type: "done", reason: "completed" };
    yield noCheckpoints ? done : { ...done, checkpoint: `turn-${turn}` };
  };
  let ids = history.length;
  const threads = createThreadManager({
    adapters: { claude: runTurn, codex: runTurn },
    publish: (msg) => published.push(msg),
    reposFor: () => [{ name: "shop-api", path: "/dev/shop-api" }],
    newId: () => `id${++ids}`,
  });
  threads.restore(historyOf(history));
  const all = () => [...history, ...published];
  const messageId = (threadId: string, text: string) => {
    const push = all().findLast(
      (p) =>
        p.kind === "event" &&
        p.threadId === threadId &&
        p.event.type === "message" &&
        p.event.text === text,
    );
    return push?.kind === "event" && push.event.type === "message" ? push.event.messageId : "";
  };
  const settled = (threadId: string) =>
    vi.waitFor(() => {
      const last = published.findLast((p) => p.kind === "thread_status" && p.threadId === threadId);
      expect(last).toMatchObject({ status: expect.stringMatching(/idle|failed/) });
    });
  const send = async (threadId: string, text: string) => {
    threads.send(threadId, text);
    await settled(threadId);
  };
  const begin = async (...texts: string[]) => {
    const threadId = threads.start(texts[0] ?? "", "sp_1");
    await settled(threadId);
    for (const text of texts.slice(1)) await send(threadId, text);
    return threadId;
  };
  const saved = () => all().map((p, i) => ({ ...p, seq: i + 1 }) as ThreadPush);
  const failNextTurn = () => {
    failNext = true;
  };
  return { threads, published, inputs, messageId, send, begin, saved, failNextTurn };
}

describe("rewinding a thread", () => {
  it("branches the agent's session off where the kept turns end", async () => {
    const { threads, inputs, messageId, send, begin } = setUp();
    const id = await begin("one", "two", "three");
    threads.rewind(id, messageId(id, "two"));
    await send(id, "two, again");
    expect(inputs.at(-1)).toMatchObject({
      prompt: "two, again",
      resumeSessionId: "s1",
      branchAt: "turn-1",
    });

    await send(id, "next");
    expect(inputs.at(-1)).toMatchObject({ prompt: "next", resumeSessionId: "s2" });
    expect(inputs.at(-1)?.branchAt).toBeUndefined();
  });

  it("can go back twice to the same place", async () => {
    const { threads, inputs, messageId, send, begin } = setUp();
    const id = await begin("one", "two");
    threads.rewind(id, messageId(id, "two"));
    await send(id, "again");
    threads.rewind(id, messageId(id, "again"));
    await send(id, "once more");
    expect(inputs.at(-1)).toMatchObject({ resumeSessionId: "s1", branchAt: "turn-1" });
  });

  it("starts fresh from the first message", async () => {
    const { threads, inputs, messageId, send, begin } = setUp();
    const id = await begin("one", "two");
    threads.rewind(id, messageId(id, "one"));
    await send(id, "start over");
    expect(inputs.at(-1)?.prompt).toBe("start over");
    expect(inputs.at(-1)?.resumeSessionId).toBeUndefined();
  });

  it("seeds a new session with a summary when there's nowhere to branch off", async () => {
    const { threads, inputs, messageId, send, begin } = setUp({ noCheckpoints: true });
    const id = await begin("one", "two");
    threads.rewind(id, messageId(id, "two"));
    await send(id, "other");
    const input = inputs.at(-1);
    expect(input?.resumeSessionId).toBeUndefined();
    expect(input?.prompt).toContain("This thread continues here in a new session.");
    expect(input?.prompt).toContain("User: one");
    expect(input?.prompt).not.toContain("two");
  });

  it("falls back to a summary after a branch fails to start", async () => {
    const { threads, inputs, messageId, send, begin, failNextTurn } = setUp();
    const id = await begin("one", "two");
    threads.rewind(id, messageId(id, "two"));
    failNextTurn();
    await send(id, "try");
    await send(id, "try again");
    expect(inputs.at(-1)?.resumeSessionId).toBeUndefined();
    expect(inputs.at(-1)?.prompt).toContain("User: one");
  });

  it("hands over with a summary when another agent has taken over since", async () => {
    const { threads, inputs, messageId, send, begin } = setUp();
    const id = await begin("one", "two");
    threads.setModel(id, "default", "codex");
    threads.rewind(id, messageId(id, "two"));
    await send(id, "other");
    expect(inputs.at(-1)?.resumeSessionId).toBeUndefined();
    expect(inputs.at(-1)?.prompt).toContain("ran on Claude until now");
  });

  it("removes the sub-threads of the turns it drops, and only those", async () => {
    const { threads, published, messageId, begin } = setUp();
    const id = await begin("delegate", "now delegate");
    const children = published.flatMap((p) => (p.kind === "thread_parent" ? [p.threadId] : []));
    expect(children).toHaveLength(2);
    threads.rewind(id, messageId(id, "now delegate"));
    const deleted = published.flatMap((p) => (p.kind === "thread_deleted" ? [p.threadId] : []));
    expect(deleted).toEqual([children[1]]);
  });

  it("waits for a running turn, but lets it be forked", async () => {
    const { threads, messageId, begin } = setUp();
    const id = await begin("one");
    threads.send(id, "wait");
    expect(() => threads.rewind(id, messageId(id, "one"))).toThrow(/still working/);
    expect(threads.fork(id, messageId(id, "wait"))).toMatch(/^th_/);
    threads.interrupt(id);
  });

  it("refuses a message from before Nok had the session, or one that's gone", async () => {
    const { threads, messageId } = setUp();
    const resume = {
      agent: "claude" as const,
      sessionId: "old",
      cwd: "/dev/shop-api",
      title: "Old",
      updatedAt: 1,
    };
    const id = threads.start("go on", "sp_1", "local", "default", resume);
    await vi.waitFor(() => threads.rename(id, "Old"));
    expect(() => threads.fork(id, messageId(id, "go on"))).toThrow(/picked this session up/);
    expect(() => threads.fork(id, "msg_nope")).toThrow(/no longer in this thread/);
  });

  it("survives a restart", async () => {
    const before = setUp();
    const id = await before.begin("one", "two", "three");
    before.threads.rewind(id, before.messageId(id, "three"));

    const after = setUp({ history: before.saved() });
    await after.send(id, "after the restart");
    expect(after.inputs.at(-1)).toMatchObject({ resumeSessionId: "s1", branchAt: "turn-2" });
  });
});

describe("forking a thread", () => {
  it("goes on from the same place and leaves the original alone", async () => {
    const { threads, published, inputs, messageId, send, begin } = setUp();
    const id = await begin("one", "two");
    const fork = threads.fork(id, messageId(id, "two"));
    expect(published.at(-1)).toMatchObject({
      kind: "thread_forked",
      threadId: fork,
      fromId: id,
      title: "Fork: one",
    });
    await send(fork, "elsewhere");
    expect(inputs.at(-1)).toMatchObject({ resumeSessionId: "s1", branchAt: "turn-1" });
    await send(id, "three");
    expect(inputs.at(-1)).toMatchObject({ resumeSessionId: "s1", branchAt: undefined });
  });

  it("survives a restart, and can itself be rewound", async () => {
    const before = setUp();
    const id = await before.begin("one", "two", "three");
    const fork = before.threads.fork(id, before.messageId(id, "three"));
    before.threads.delete(id);

    const after = setUp({ history: before.saved() });
    after.threads.rewind(fork, before.messageId(id, "two"));
    await after.send(fork, "other");
    expect(after.inputs.at(-1)).toMatchObject({ resumeSessionId: "s1", branchAt: "turn-1" });
  });
});
