import type {
  AgentId,
  AgentStatuses,
  ApprovalDecision,
  Commit,
  RepoChanges,
  RepoInfo,
  Resume,
  RpcParams,
  Space,
  TerminalPush,
  ThreadMode,
  ThreadPush,
} from "@nok/contracts";
import { connectDaemon, type DaemonClient, type DaemonStatus } from "./daemon-client.ts";
import {
  applyPush,
  emptyThreads,
  fromSnapshot,
  markRead,
  setChanges,
  type ThreadsState,
} from "./thread-store.ts";

/** The slice of localStorage the session needs; a Map-backed one works in tests. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SessionState {
  status: DaemonStatus;
  agents: AgentStatuses | null;
  spaces: Space[] | null;
  threads: ThreadsState;
  activeSpaceId: string | null;
  activeThreadId: string | null;
  requestError: string | null;
  newThreadModel: string;
  newThreadAgent: AgentId;
  newThreadModes: Record<string, ThreadMode>;
}

export interface Session {
  getState(): SessionState;
  subscribe(listener: () => void): () => void;
  /** Live terminal output. Kept out of state: it's a stream, and xterm holds the screen. */
  onTerminal(listener: (msg: TerminalPush) => void): () => void;
  close(): void;
  request: DaemonClient["request"];
  /** Runs a request and shows its failure as the session's request error. */
  run(promise: Promise<unknown>): void;
  clearError(): void;
  selectSpace(spaceId: string): void;
  createSpace(params: RpcParams<"space.create">): Promise<Space>;
  updateSpace(params: RpcParams<"space.update">): Promise<Space>;
  removeSpace(spaceId: string): void;
  inspectRepo(path: string): Promise<RepoInfo>;
  suggestRepos(): Promise<RepoInfo[]>;
  openThread(threadId: string | null): void;
  setNewThreadMode(mode: ThreadMode): void;
  /** Picks the model (and agent) for new threads and the open one; another agent takes over. */
  setModel(model: string, agent?: AgentId): void;
  startThread(prompt: string, resume?: Resume): void;
  sendMessage(prompt: string): void;
  /** Hands the open thread to another agent (on its default model) and carries on. */
  continueWith(agent: AgentId, prompt: string): void;
  interrupt(): void;
  answerApproval(approvalId: string, decision: ApprovalDecision): void;
  commit(message: string): Promise<Commit[]>;
  discard(): void;
}

export interface SessionOptions {
  url: string;
  token?: string;
  storage: KeyValueStorage;
  /** Injected so tests can drive the session without a socket. */
  connect?: typeof connectDaemon;
}

const ACTIVE_SPACE_KEY = "nok.activeSpace";
const MODEL_KEY = "nok.model";
const AGENT_KEY = "nok.agent";
const FIRST_MODEL = "sonnet";
const modeKey = (spaceId: string) => `nok.threadMode.${spaceId}`;

const offline = () => Promise.reject(new Error("Not connected to the Nok daemon."));

/** A remembered space that no longer exists falls back to the first one. */
export function activeSpace(state: SessionState): Space | null {
  return state.spaces?.find((s) => s.id === state.activeSpaceId) ?? state.spaces?.[0] ?? null;
}

export function newThreadMode(state: SessionState): ThreadMode {
  const space = activeSpace(state);
  return space ? (state.newThreadModes[space.id] ?? "local") : "local";
}

export function createSession({
  url,
  token,
  storage,
  connect = connectDaemon,
}: SessionOptions): Session {
  let state: SessionState = {
    status: "connecting",
    agents: null,
    spaces: null,
    threads: emptyThreads,
    activeSpaceId: storage.getItem(ACTIVE_SPACE_KEY),
    activeThreadId: null,
    requestError: null,
    newThreadModel: storage.getItem(MODEL_KEY) ?? FIRST_MODEL,
    newThreadAgent: storage.getItem(AGENT_KEY) === "codex" ? "codex" : "claude",
    newThreadModes: {},
  };
  const listeners = new Set<() => void>();
  const terminalListeners = new Set<(msg: TerminalPush) => void>();
  const set = (patch: Partial<SessionState>) => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  };
  const setThreads = (update: (threads: ThreadsState) => ThreadsState) => {
    const threads = update(state.threads);
    if (threads !== state.threads) set({ threads });
  };

  // Between (re)connecting and the snapshot arriving, live pushes wait here.
  let buffer: ThreadPush[] | null = null;
  const client = connect({
    url,
    token,
    onStatus: (status) => set({ status }),
    onPush: (msg) => {
      if (buffer) buffer.push(msg);
      else setThreads((t) => applyPush(t, msg, state.activeThreadId));
    },
    onSpaces: (spaces) => set({ spaces }),
    onTerminal: (msg) => {
      for (const listener of terminalListeners) listener(msg);
    },
    onConnect: (c) => {
      buffer = [];
      c.request("threads.snapshot", {}).then(
        ({ pushes, seq }) => {
          // Pushes that arrived meanwhile; applyPush skips any the snapshot covers.
          const pending = buffer ?? [];
          buffer = null;
          set({
            threads: pending.reduce(
              (acc, msg) => applyPush(acc, msg, state.activeThreadId),
              fromSnapshot(pushes, seq),
            ),
          });
        },
        () => {
          buffer = null;
        },
      );
      c.request("spaces.list", {}).then(
        (r) => set({ spaces: r.spaces }),
        () => {},
      );
      c.request("agents.status", {}).then(
        (agents) => set({ agents }),
        () => {},
      );
    },
  });

  const request: DaemonClient["request"] = (method, params) => client.request(method, params);
  const run = <T>(promise: Promise<T>, onOk?: (value: T) => void) => {
    set({ requestError: null });
    promise.then(onOk, (err: Error) => set({ requestError: err.message }));
  };
  const withThread = (action: (threadId: string) => void) => {
    if (state.activeThreadId) action(state.activeThreadId);
  };

  const selectSpace = (spaceId: string) => {
    storage.setItem(ACTIVE_SPACE_KEY, spaceId);
    set({ activeSpaceId: spaceId, activeThreadId: null });
  };

  const openThread = (threadId: string | null) => {
    // The thread's space becomes the active one, so ⌘N starts the next thread beside it.
    const spaceId = threadId ? state.threads.byId[threadId]?.spaceId : null;
    if (spaceId && spaceId !== state.activeSpaceId) storage.setItem(ACTIVE_SPACE_KEY, spaceId);
    set({ activeThreadId: threadId, activeSpaceId: spaceId ?? state.activeSpaceId });
    if (!threadId) return;
    setThreads((t) => markRead(t, threadId));
    // Changes aren't kept across daemon restarts; read them fresh from disk.
    request("thread.changes", { threadId }).then(
      (r: { repos: RepoChanges[] }) => setThreads((t) => setChanges(t, threadId, r.repos)),
      () => {},
    );
  };

  // Modes are remembered per space; load the stored ones as spaces arrive.
  listeners.add(() => {
    for (const space of state.spaces ?? []) {
      if (space.id in state.newThreadModes) continue;
      const stored = storage.getItem(modeKey(space.id)) as ThreadMode | null;
      set({ newThreadModes: { ...state.newThreadModes, [space.id]: stored ?? "local" } });
    }
  });

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onTerminal(listener) {
      terminalListeners.add(listener);
      return () => terminalListeners.delete(listener);
    },
    close: () => client.close(),
    request,
    run: (promise) => run(promise),
    clearError: () => set({ requestError: null }),
    selectSpace,
    createSpace: (params) =>
      request("space.create", params).then((space) => {
        selectSpace(space.id);
        return space;
      }),
    updateSpace: (params) => request("space.update", params),
    removeSpace: (spaceId) => run(request("space.remove", { spaceId })),
    inspectRepo: (path) => request("repo.inspect", { path }),
    suggestRepos: () => request("repos.suggest", {}).then((r) => r.repos),
    openThread,
    setNewThreadMode(mode) {
      const space = activeSpace(state);
      if (!space) return;
      storage.setItem(modeKey(space.id), mode);
      set({ newThreadModes: { ...state.newThreadModes, [space.id]: mode } });
    },
    setModel(model, agent = state.newThreadAgent) {
      storage.setItem(MODEL_KEY, model);
      storage.setItem(AGENT_KEY, agent);
      set({ newThreadModel: model, newThreadAgent: agent });
      withThread((threadId) => run(request("thread.model", { threadId, model, agent })));
    },
    startThread(prompt, resume) {
      const space = activeSpace(state);
      if (!space) return;
      run(
        request("thread.start", {
          spaceId: space.id,
          prompt,
          mode: newThreadMode(state),
          model: state.newThreadModel,
          agent: state.newThreadAgent,
          resume,
        }),
        (r) => openThread(r.threadId),
      );
    },
    continueWith(agent, prompt) {
      withThread((threadId) => {
        const scheduled = state.threads.byId[threadId]?.scheduled;
        run(
          (scheduled ? request("thread.unschedule", { threadId }) : Promise.resolve())
            .then(() => request("thread.model", { threadId, model: "default", agent }))
            .then(() => request("thread.send", { threadId, prompt })),
        );
      });
    },
    sendMessage: (prompt) =>
      withThread((threadId) => run(request("thread.send", { threadId, prompt }))),
    interrupt: () => withThread((threadId) => run(request("thread.interrupt", { threadId }))),
    answerApproval: (approvalId, decision) =>
      withThread((threadId) => run(request("thread.approve", { threadId, approvalId, decision }))),
    commit(message) {
      const threadId = state.activeThreadId;
      if (!threadId) return offline();
      set({ requestError: null });
      return request("thread.commit", { threadId, message }).then((r) => r.commits);
    },
    discard: () => withThread((threadId) => run(request("thread.discard", { threadId }))),
  };
}
