import type { RpcMethod, Space, TerminalPush, ThreadPush } from "@nok/contracts";
import { describe, expect, it, vi } from "vitest";
import type { DaemonClientOptions } from "./daemon-client.ts";
import { activeSpace, createSession, newThreadMode } from "./session.ts";

const space = (id: string): Space =>
  ({ id, name: id, repos: [], createdAt: 0 }) as unknown as Space;

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    map,
  };
}

/** A fake daemon: answers requests from a table and lets the test push messages. */
function fakeDaemon(answers: Partial<Record<RpcMethod, unknown>>) {
  const calls: { method: string; params: unknown }[] = [];
  let options: DaemonClientOptions | undefined;
  const client = {
    request: vi.fn((method: RpcMethod, params: unknown) => {
      calls.push({ method, params });
      return method in answers ? Promise.resolve(answers[method]) : Promise.reject(new Error("no"));
    }),
    close: vi.fn(),
  };
  const connect = (o: DaemonClientOptions) => {
    options = o;
    return client as never;
  };
  return {
    calls,
    connect,
    open: () => {
      options?.onStatus("connected");
      options?.onConnect?.(client as never);
    },
    push: (msg: ThreadPush) => options?.onPush(msg),
    terminal: (msg: TerminalPush) => options?.onTerminal?.(msg),
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("createSession", () => {
  it("loads spaces and the snapshot on connect, applying pushes that raced it", async () => {
    const daemon = fakeDaemon({
      "spaces.list": { spaces: [space("a"), space("b")] },
      "threads.snapshot": {
        pushes: [{ kind: "thread_space", seq: 1, threadId: "t1", spaceId: "a" }],
        seq: 1,
      },
    });
    const session = createSession({
      url: "ws://x",
      storage: memoryStorage(),
      connect: daemon.connect,
    });
    daemon.open();
    daemon.push({ kind: "thread_renamed", seq: 2, threadId: "t1", title: "Fix login" });
    await flush();
    const state = session.getState();
    expect(state.status).toBe("connected");
    expect(activeSpace(state)?.id).toBe("a");
    expect(state.threads.byId.t1?.title).toBe("Fix login");
  });

  it("remembers the chosen space and each space's thread mode", async () => {
    const storage = memoryStorage({ "nok.threadMode.b": "worktree" });
    const daemon = fakeDaemon({ "spaces.list": { spaces: [space("a"), space("b")] } });
    const session = createSession({ url: "ws://x", storage, connect: daemon.connect });
    daemon.open();
    await flush();
    session.selectSpace("b");
    expect(storage.map.get("nok.activeSpace")).toBe("b");
    expect(newThreadMode(session.getState())).toBe("worktree");
    session.selectSpace("a");
    session.setNewThreadMode("worktree");
    expect(storage.map.get("nok.threadMode.a")).toBe("worktree");
  });

  it("starts a thread in the active space with the chosen model and opens it", async () => {
    const daemon = fakeDaemon({
      "spaces.list": { spaces: [space("a")] },
      "thread.start": { threadId: "t9" },
    });
    const session = createSession({
      url: "ws://x",
      storage: memoryStorage(),
      connect: daemon.connect,
    });
    daemon.open();
    await flush();
    session.setModel("opus");
    session.startThread("Fix the bug");
    await flush();
    expect(daemon.calls.find((c) => c.method === "thread.start")?.params).toEqual({
      spaceId: "a",
      prompt: "Fix the bug",
      mode: "local",
      model: "opus",
      agent: "claude",
      resume: undefined,
    });
    expect(session.getState().activeThreadId).toBe("t9");
  });

  it("shows a failed request as the request error", async () => {
    const daemon = fakeDaemon({});
    const session = createSession({
      url: "ws://x",
      storage: memoryStorage(),
      connect: daemon.connect,
    });
    session.removeSpace("a");
    await flush();
    expect(session.getState().requestError).toBe("no");
  });
});

describe("openThread", () => {
  it("makes the thread's space active", async () => {
    const storage = memoryStorage();
    const daemon = fakeDaemon({
      "spaces.list": { spaces: [space("a"), space("b")] },
      "threads.snapshot": {
        pushes: [{ kind: "thread_space", seq: 1, threadId: "t1", spaceId: "b" }],
        seq: 1,
      },
    });
    const session = createSession({ url: "ws://x", storage, connect: daemon.connect });
    daemon.open();
    await flush();
    session.openThread("t1");
    expect(activeSpace(session.getState())?.id).toBe("b");
    expect(storage.map.get("nok.activeSpace")).toBe("b");
  });
});

describe("onTerminal", () => {
  it("streams terminal output to listeners without touching state", () => {
    const daemon = fakeDaemon({});
    const session = createSession({
      url: "ws://x",
      storage: memoryStorage(),
      connect: daemon.connect,
    });
    const before = session.getState();
    const seen: TerminalPush[] = [];
    const off = session.onTerminal((m) => seen.push(m));
    daemon.terminal({ kind: "terminal_output", terminalId: "x", data: "hi" });
    off();
    daemon.terminal({ kind: "terminal_exit", terminalId: "x", exitCode: 0 });
    expect(seen).toEqual([{ kind: "terminal_output", terminalId: "x", data: "hi" }]);
    expect(session.getState()).toBe(before);
  });
});

describe("continueWith", () => {
  it("switches the open thread to the other agent, then sends", async () => {
    const daemon = fakeDaemon({
      "threads.snapshot": {
        pushes: [{ kind: "thread_space", seq: 1, threadId: "t1", spaceId: "a" }],
        seq: 1,
      },
      "thread.model": { ok: true },
      "thread.send": { ok: true },
    });
    const session = createSession({
      url: "ws://x",
      storage: memoryStorage(),
      connect: daemon.connect,
    });
    daemon.open();
    await flush();
    session.openThread("t1");
    session.continueWith("codex", "Continue.");
    await flush();
    const calls = daemon.calls.filter(
      (c) => c.method.startsWith("thread.") && c.method !== "thread.changes",
    );
    expect(calls).toEqual([
      { method: "thread.model", params: { threadId: "t1", model: "default", agent: "codex" } },
      { method: "thread.send", params: { threadId: "t1", prompt: "Continue." } },
    ]);
  });
});
