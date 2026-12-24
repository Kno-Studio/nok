import type { AgentStatus, RpcMethod, Space, TerminalPush, ThreadPush } from "@nok/contracts";
import { describe, expect, it, vi } from "vitest";
import type { DaemonClientOptions } from "./daemon-client.ts";
import {
  activeSpace,
  createSession,
  fitEffort,
  newThreadMode,
  newThreadPermission,
  profileSpaces,
} from "./session.ts";

const space = (id: string, profileId = "pr_personal", trusted = false): Space => ({
  id,
  name: id,
  profileId,
  repos: [{ path: `/r/${id}`, name: id, branch: "main", git: true, trusted }],
});

const profile = (id: string, agent: "claude" | "codex" = "claude") => ({
  id,
  name: id,
  git: null,
  agent,
  memoryPath: `/home/nok/.nok/profiles/${id}/MEMORY.md`,
});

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

  it("starts threads locally where a folder has no git", async () => {
    const plain = space("a");
    const storage = memoryStorage({ "nok.threadMode.a": "worktree" });
    const daemon = fakeDaemon({
      "spaces.list": {
        spaces: [{ ...plain, repos: plain.repos.map((r) => ({ ...r, git: false })) }],
      },
    });
    const session = createSession({ url: "ws://x", storage, connect: daemon.connect });
    daemon.open();
    await flush();
    expect(newThreadMode(session.getState())).toBe("local");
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
      images: [],
      mode: "local",
      model: "opus",
      effort: null,
      agent: "claude",
      permission: "auto",
      planning: false,
      resume: undefined,
    });
    expect(session.getState().activeThreadId).toBe("t9");
  });

  it("resumes a session with the agent that wrote it, on that agent's default model", async () => {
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
    session.setModel("opus", "claude");
    const resume = {
      agent: "codex" as const,
      sessionId: "s1",
      cwd: "/a",
      title: "Old",
      updatedAt: 1,
    };
    session.startThread("Go on", resume);
    expect(daemon.calls.find((c) => c.method === "thread.start")?.params).toMatchObject({
      agent: "codex",
      model: "default",
      resume,
    });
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

  it("starts new threads on an agent that's here when the chosen one isn't installed", async () => {
    const status = (installed: boolean) => ({ installed, signedIn: installed });
    const storage = memoryStorage();
    const daemon = fakeDaemon({
      "agents.status": { claude: status(false), codex: status(true) },
    });
    const session = createSession({ url: "ws://x", storage, connect: daemon.connect });
    daemon.open();
    await flush();
    expect(session.getState().newThreadAgent).toBe("codex");
    expect([...storage.map.values()]).not.toContain("codex");
  });

  it("shows the active profile's spaces and starts on its preferred agent", async () => {
    const storage = memoryStorage();
    const daemon = fakeDaemon({
      "spaces.list": { spaces: [space("a"), space("w", "pr_work")] },
      "profiles.list": { profiles: [profile("pr_personal"), profile("pr_work", "codex")] },
    });
    const session = createSession({ url: "ws://x", storage, connect: daemon.connect });
    daemon.open();
    await flush();
    expect(profileSpaces(session.getState()).map((s) => s.id)).toEqual(["a"]);
    session.selectProfile("pr_work");
    const state = session.getState();
    expect(activeSpace(state)?.id).toBe("w");
    expect(state.newThreadAgent).toBe("codex");
    expect(state.newThreadModel).toBe("default");
    expect(storage.map.get("nok.activeProfile")).toBe("pr_work");
  });

  it("comes back to the thread that was open in a profile", async () => {
    const daemon = fakeDaemon({
      "spaces.list": { spaces: [space("a"), space("w", "pr_work")] },
      "profiles.list": { profiles: [profile("pr_personal"), profile("pr_work")] },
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
    await flush();
    session.openThread("t1");
    session.selectProfile("pr_work");
    expect(session.getState().activeThreadId).toBeNull();
    session.selectProfile("pr_personal");
    expect(session.getState().activeThreadId).toBe("t1");
  });

  it("reopens the thread that was open before a reload, unless it's gone", async () => {
    const storage = memoryStorage();
    const load = async (threadId: string) => {
      const daemon = fakeDaemon({
        "spaces.list": { spaces: [space("a")] },
        "threads.snapshot": {
          pushes: [{ kind: "thread_space", seq: 1, threadId, spaceId: "a" }],
          seq: 1,
        },
      });
      const session = createSession({ url: "ws://x", storage, connect: daemon.connect });
      daemon.open();
      await flush();
      return session;
    };
    (await load("t1")).openThread("t1");
    expect((await load("t1")).getState().activeThreadId).toBe("t1");
    expect((await load("t2")).getState().activeThreadId).toBeNull();
    expect((await load("t1")).getState().activeThreadId).toBeNull();
  });

  it("starts threads in Auto until told otherwise, and Full access only in a trusted space", async () => {
    const daemon = fakeDaemon({
      "spaces.list": { spaces: [space("a"), space("t", "pr_personal", true)] },
      "thread.start": { threadId: "t1" },
    });
    const storage = memoryStorage();
    const session = createSession({ url: "ws://x", storage, connect: daemon.connect });
    daemon.open();
    await flush();
    expect(newThreadPermission(session.getState())).toBe("auto");
    session.setDefaultPermission("full_access");
    expect(newThreadPermission(session.getState())).toBe("auto");
    session.selectSpace("t");
    expect(newThreadPermission(session.getState())).toBe("full_access");
    session.startThread("go");
    await flush();
    expect(daemon.calls.find((c) => c.method === "thread.start")?.params).toMatchObject({
      spaceId: "t",
      permission: "full_access",
    });
  });

  it("puts a space's own mode over the default, and the start screen's over both, once", async () => {
    const daemon = fakeDaemon({
      "spaces.list": { spaces: [space("a", "pr_personal", true)] },
      "thread.start": { threadId: "t1" },
      "thread.changes": { repos: [] },
    });
    const storage = memoryStorage();
    const session = createSession({ url: "ws://x", storage, connect: daemon.connect });
    const mode = () => newThreadPermission(session.getState());
    daemon.open();
    await flush();
    session.setDefaultPermission("auto");
    expect(mode()).toBe("auto");
    session.setSpacePermission("a", "auto_edit");
    expect(mode()).toBe("auto_edit");
    session.setPermission("supervised");
    session.setPlanning(true);
    expect(mode()).toBe("supervised");
    session.startThread("go");
    await flush();
    expect(daemon.calls.find((c) => c.method === "thread.start")?.params).toMatchObject({
      permission: "supervised",
      planning: true,
    });
    expect(mode()).toBe("auto_edit");
    expect(session.getState().nextPlanning).toBe(false);

    const again = fakeDaemon({ "spaces.list": { spaces: [space("a", "pr_personal", true)] } });
    const reloaded = createSession({ url: "ws://x", storage, connect: again.connect });
    again.open();
    await flush();
    expect(newThreadPermission(reloaded.getState())).toBe("auto_edit");
    reloaded.setSpacePermission("a", null);
    expect(newThreadPermission(reloaded.getState())).toBe("auto");
  });

  it("answers an approval for the session, and approves a plan", async () => {
    const daemon = fakeDaemon({
      "spaces.list": { spaces: [space("a")] },
      "thread.approve": { ok: true },
      "thread.approvePlan": { ok: true },
      "thread.changes": { repos: [] },
    });
    const session = createSession({
      url: "ws://x",
      storage: memoryStorage(),
      connect: daemon.connect,
    });
    daemon.open();
    await flush();
    session.openThread("t1");
    session.answerApproval("ap_1", "allow", { remember: "session" });
    session.approvePlan();
    await flush();
    expect(daemon.calls.filter((c) => c.method.startsWith("thread.ap"))).toEqual([
      {
        method: "thread.approve",
        params: { threadId: "t1", approvalId: "ap_1", decision: "allow", remember: "session" },
      },
      { method: "thread.approvePlan", params: { threadId: "t1" } },
    ]);
  });
});

describe("fitEffort", () => {
  const model = { id: "m", label: "M", description: null, more: false };
  const fitted = (efforts?: string[], defaultEffort?: string) => {
    const status = { models: [{ ...model, efforts, defaultEffort }] } as unknown as AgentStatus;
    return fitEffort({ codex: status }, "codex", "m", "max");
  };

  it("keeps a level the model has, and otherwise takes the model's own default", () => {
    expect(fitted(["low", "max"])).toBe("max");
    expect(fitted(["low", "medium"], "medium")).toBe("medium");
    expect(fitted(["low"])).toBeNull();
    expect(fitted()).toBeNull();
    expect(fitEffort(null, "codex", "m", "max")).toBe("max");
  });
});
