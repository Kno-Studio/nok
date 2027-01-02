import {
  AccessMode,
  AgentId,
  type AgentStatuses,
  type ApprovalDecision,
  type BrowserPush,
  type Commit,
  DEFAULT_AGENT,
  Effort,
  type Profile,
  type QuestionAnswers,
  type RememberScope,
  type RepoChanges,
  type RepoInfo,
  type RepoRules,
  type Resume,
  type RpcInput,
  type RpcResult,
  type Space,
  type TerminalPush,
  type ThreadMode,
  type ThreadPush,
} from "@nok/contracts";
import { connectDaemon, type DaemonClient, type DaemonStatus } from "./daemon-client.ts";
import {
  applyPush,
  emptyThreads,
  fromHeads,
  markRead,
  setChanges,
  type ThreadsState,
  withTranscript,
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
  profiles: Profile[] | null;
  activeProfileId: string;
  threads: ThreadsState;
  activeSpaceId: string | null;
  activeThreadId: string | null;
  requestError: string | null;
  newThreadModel: string;
  newThreadEffort: Effort | null;
  newThreadAgent: AgentId;
  newThreadModes: Record<string, ThreadMode>;
  /** What new threads start with, unless their space has its own. */
  defaultPermission: AccessMode;
  spacePermissions: Record<string, AccessMode>;
  /** Picked on the start screen, for the next thread only. */
  nextPermission: AccessMode | null;
  nextPlanning: boolean;
}

/** How the user answers an approval; see `thread.approve`. */
export interface ApprovalReply {
  remember?: RememberScope;
  reason?: string;
  answers?: QuestionAnswers;
}

export interface Session {
  getState(): SessionState;
  subscribe(listener: () => void): () => void;
  /** Live terminal output. Kept out of state: it's a stream, and xterm holds the screen. */
  onTerminal(listener: (msg: TerminalPush) => void): () => void;
  /** Commands from agents for the desktop app's browser. */
  onBrowser(listener: (msg: BrowserPush) => void): () => void;
  close(): void;
  request: DaemonClient["request"];
  /** Runs a request and shows its failure as the session's request error. */
  run(promise: Promise<unknown>): void;
  /** Looks for the agents again, e.g. after installing or signing in to one. */
  checkAgents(): Promise<void>;
  clearError(): void;
  /** Shows that profile's spaces and the thread last open in it; new ones start on its agent. */
  selectProfile(profileId: string): void;
  createProfile(params: RpcInput<"profile.create">): Promise<Profile>;
  updateProfile(params: RpcInput<"profile.update">): Promise<Profile>;
  removeProfile(profileId: string): Promise<void>;
  selectSpace(spaceId: string): void;
  createSpace(params: RpcInput<"space.create">): Promise<Space>;
  updateSpace(params: RpcInput<"space.update">): Promise<Space>;
  removeSpace(spaceId: string): void;
  /** Opens a folder as a project in the active profile and makes it the active one. */
  openProject(path: string): Promise<RpcResult<"project.open">>;
  inspectRepo(path: string): Promise<RepoInfo>;
  suggestRepos(): Promise<RepoInfo[]>;
  openThread(threadId: string | null): void;
  setNewThreadMode(mode: ThreadMode): void;
  /** Picks the model (and agent) for new threads and the open one; another agent takes over. */
  setModel(model: string, agent?: AgentId): void;
  /** How hard new threads and the open one think. Null leaves it to the agent. */
  setEffort(effort: Effort | null): void;
  startThread(prompt: string, resume?: Resume, images?: string[]): void;
  sendMessage(prompt: string, images?: string[]): void;
  /** Hands the open thread to another agent (on its default model) and carries on. */
  continueWith(agent: AgentId, prompt: string): void;
  interrupt(): void;
  answerApproval(approvalId: string, decision: ApprovalDecision, reply?: ApprovalReply): void;
  /** For the open thread, from its next turn, or else the next new one. */
  setPermission(mode: AccessMode): void;
  setPlanning(on: boolean): void;
  setDefaultPermission(mode: AccessMode): void;
  /** Null goes back to the default. */
  setSpacePermission(spaceId: string, mode: AccessMode | null): void;
  approvePlan(): void;
  listRules(spaceId: string): Promise<RepoRules[]>;
  removeRule(params: RpcInput<"rule.remove">): Promise<void>;
  trustRepo(path: string, trusted: boolean): Promise<void>;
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
const ACTIVE_THREAD_KEY = "nok.activeThread";
const MODEL_KEY = "nok.model";
const EFFORT_KEY = "nok.effort";
const AGENT_KEY = "nok.agent";
const PROFILE_KEY = "nok.activeProfile";
const DEFAULT_PERMISSION_KEY = "nok.defaultPermission";
const DEFAULT_PROFILE = "pr_personal";
const FIRST_MODEL = "sonnet";
const permissionKey = (spaceId: string) => `nok.permission.${spaceId}`;
const modeKey = (spaceId: string) => `nok.threadMode.${spaceId}`;

const offline = () => Promise.reject(new Error("Not connected to the Nok daemon."));

/** A remembered profile that no longer exists falls back to the first one. */
export function activeProfile(state: SessionState): Profile | null {
  return state.profiles?.find((p) => p.id === state.activeProfileId) ?? state.profiles?.[0] ?? null;
}

export const activeProfileId = (state: SessionState): string =>
  activeProfile(state)?.id ?? state.activeProfileId;

export const spacesOf = (spaces: Space[] | null, profileId: string): Space[] =>
  spaces?.filter((s) => s.profileId === profileId) ?? [];

/** The spaces of the active profile, which is all the sidebar shows. */
export function profileSpaces(state: SessionState): Space[] {
  return spacesOf(state.spaces, activeProfileId(state));
}

/** A remembered space outside the active profile falls back to the profile's first. */
export function activeSpace(state: SessionState): Space | null {
  const spaces = profileSpaces(state);
  return spaces.find((s) => s.id === state.activeSpaceId) ?? spaces[0] ?? null;
}

/** Worktrees need git in every folder. */
export const hasGit = (space: Space) => space.repos.every((r) => r.git);

/** Full access only where every repo is trusted; elsewhere new threads start in Auto. */
export function newThreadPermission(state: SessionState): AccessMode {
  const space = activeSpace(state);
  const mode =
    state.nextPermission ??
    (space ? state.spacePermissions[space.id] : undefined) ??
    state.defaultPermission;
  if (mode !== "full_access") return mode;
  return space && space.repos.length > 0 && space.repos.every((r) => r.trusted) ? mode : "auto";
}

/** The same effort on another model, or that model's own default where it has no such level. */
export function fitEffort(
  agents: AgentStatuses | null,
  agent: AgentId,
  model: string,
  effort: Effort | null,
): Effort | null {
  const found = agents?.[agent]?.models.find((m) => m.id === model);
  if (!effort || !found || found.efforts?.includes(effort)) return effort;
  return found.defaultEffort ?? null;
}

export function newThreadMode(state: SessionState): ThreadMode {
  const space = activeSpace(state);
  return space && hasGit(space) ? (state.newThreadModes[space.id] ?? "local") : "local";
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
    profiles: null,
    activeProfileId: storage.getItem(PROFILE_KEY) ?? DEFAULT_PROFILE,
    threads: emptyThreads,
    activeSpaceId: storage.getItem(ACTIVE_SPACE_KEY),
    activeThreadId: storage.getItem(ACTIVE_THREAD_KEY) || null,
    requestError: null,
    newThreadModel: storage.getItem(MODEL_KEY) ?? FIRST_MODEL,
    newThreadEffort: Effort.safeParse(storage.getItem(EFFORT_KEY)).data ?? null,
    newThreadAgent: AgentId.safeParse(storage.getItem(AGENT_KEY)).data ?? DEFAULT_AGENT,
    newThreadModes: {},
    defaultPermission: AccessMode.safeParse(storage.getItem(DEFAULT_PERMISSION_KEY)).data ?? "auto",
    spacePermissions: {},
    nextPermission: null,
    nextPlanning: false,
  };
  const listeners = new Set<() => void>();
  const terminalListeners = new Set<(msg: TerminalPush) => void>();
  const browserListeners = new Set<(msg: BrowserPush) => void>();
  const set = (patch: Partial<SessionState>) => {
    const { activeThreadId, activeSpaceId } = state;
    state = { ...state, ...patch };
    if (state.activeSpaceId !== activeSpaceId) {
      state = { ...state, nextPermission: null, nextPlanning: false };
    }
    if (state.activeThreadId !== activeThreadId) {
      storage.setItem(ACTIVE_THREAD_KEY, state.activeThreadId ?? "");
    }
    for (const listener of listeners) listener();
  };
  const setThreads = (update: (threads: ThreadsState) => ThreadsState) => {
    const threads = update(state.threads);
    if (threads !== state.threads) set({ threads });
  };

  // Between (re)connecting and the threads arriving, live pushes wait here.
  let buffer: ThreadPush[] | null = null;
  /** Transcripts on their way, with what's been pushed to each thread since it was asked for. */
  const loading = new Map<string, ThreadPush[]>();
  let restored = false;
  const client = connect({
    url,
    token,
    onStatus: (status) => set({ status }),
    onPush: (msg) => {
      loading.get(msg.threadId)?.push(msg);
      if (buffer) buffer.push(msg);
      else setThreads((t) => applyPush(t, msg, state.activeThreadId));
    },
    onSpaces: (spaces) => set({ spaces }),
    onProfiles: (profiles) => set({ profiles }),
    onTerminal: (msg) => {
      for (const listener of terminalListeners) listener(msg);
    },
    onBrowser: (msg) => {
      for (const listener of browserListeners) listener(msg);
    },
    onConnect: (c) => {
      buffer = [];
      loading.clear();
      // With the list, so a reconnect doesn't blank the open thread in between.
      const shown = state.activeThreadId;
      const transcript = shown
        ? c.request("thread.events", { threadId: shown }).catch(() => null)
        : null;
      Promise.all([c.request("threads.list", {}), transcript]).then(
        ([list, events]) => {
          const listed = fromHeads(list.threads, list.usage, list.seq);
          const threads = shown && events ? withTranscript(listed, shown, events) : listed;
          // Pushes that arrived meanwhile; applyPush skips any already covered.
          const pending = buffer ?? [];
          buffer = null;
          set({
            threads: pending.reduce(
              (acc, msg) => applyPush(acc, msg, state.activeThreadId),
              threads,
            ),
          });
          // The thread that was open before a reload, unless it's gone.
          const open = state.activeThreadId;
          if (!restored && open) openThread(state.threads.byId[open] ? open : null);
          else if (open) loadTranscript(open);
          restored = true;
        },
        () => {
          buffer = null;
        },
      );
      c.request("spaces.list", {}).then(
        (r) => set({ spaces: r.spaces }),
        () => {},
      );
      c.request("profiles.list", {}).then(
        (r) => set({ profiles: r.profiles }),
        () => {},
      );
      checkAgents().catch(() => {});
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

  const setNewEffort = (effort: Effort | null) => {
    storage.setItem(EFFORT_KEY, effort ?? "");
    set({ newThreadEffort: effort });
  };
  const switchModel = async (threadId: string, model: string, agent: AgentId) => {
    const before = state.threads.byId[threadId]?.effort ?? null;
    const effort = fitEffort(state.agents, agent, model, before);
    await request("thread.model", { threadId, model, agent });
    if (effort !== before) await request("thread.effort", { threadId, effort });
  };

  const checkAgents = async () => {
    const agents = await request("agents.status", {});
    set({ agents });
    // New threads can't start on an agent that isn't here. The user's own choice stays saved.
    const ready = Object.keys(agents).find((id) => agents[id]?.installed && agents[id].signedIn);
    if (ready && !agents[state.newThreadAgent]?.installed) {
      set({ newThreadAgent: ready, newThreadModel: "default" });
    }
  };

  const selectSpace = (spaceId: string) => {
    storage.setItem(ACTIVE_SPACE_KEY, spaceId);
    const profileId = state.spaces?.find((s) => s.id === spaceId)?.profileId;
    if (profileId && profileId !== state.activeProfileId) storage.setItem(PROFILE_KEY, profileId);
    set({
      activeSpaceId: spaceId,
      activeThreadId: null,
      activeProfileId: profileId ?? state.activeProfileId,
    });
  };

  const lastThreads = new Map<string, string | null>();

  const selectProfile = (profileId: string) => {
    if (profileId === state.activeProfileId) return;
    lastThreads.set(state.activeProfileId, state.activeThreadId);
    storage.setItem(PROFILE_KEY, profileId);
    set({ activeProfileId: profileId, activeThreadId: null });
    const last = lastThreads.get(profileId);
    if (last && state.threads.byId[last]) openThread(last);
    const agent = activeProfile(state)?.agent;
    if (agent && agent !== state.newThreadAgent) {
      // Models belong to an agent, so the new agent starts on its default one.
      storage.setItem(AGENT_KEY, agent);
      storage.setItem(MODEL_KEY, "default");
      set({ newThreadAgent: agent, newThreadModel: "default" });
    }
  };

  const loadTranscript = (threadId: string) => {
    if (state.threads.byId[threadId]?.loadedTo !== null || loading.has(threadId)) return;
    const missed: ThreadPush[] = [];
    loading.set(threadId, missed);
    // A reconnect starts over, so an answer from before it doesn't count.
    const finish = () => loading.get(threadId) === missed && loading.delete(threadId);
    request("thread.events", { threadId }).then(
      (events) => {
        if (finish()) setThreads((t) => withTranscript(t, threadId, events, missed));
      },
      (err: Error) => {
        if (finish() && state.status === "connected") set({ requestError: err.message });
      },
    );
  };

  const openThread = (threadId: string | null) => {
    // The thread's space (and its profile) become the active ones, so ⌘N starts beside it.
    const spaceId = threadId ? state.threads.byId[threadId]?.spaceId : null;
    if (spaceId && spaceId !== state.activeSpaceId) storage.setItem(ACTIVE_SPACE_KEY, spaceId);
    const profileId = state.spaces?.find((s) => s.id === spaceId)?.profileId;
    if (profileId && profileId !== state.activeProfileId) storage.setItem(PROFILE_KEY, profileId);
    set({
      activeThreadId: threadId,
      activeSpaceId: spaceId ?? state.activeSpaceId,
      activeProfileId: profileId ?? state.activeProfileId,
    });
    if (!threadId) return;
    loadTranscript(threadId);
    setThreads((t) => markRead(t, threadId));
    // Changes aren't kept across daemon restarts; read them fresh from disk.
    request("thread.changes", { threadId }).then(
      (r: { repos: RepoChanges[] }) => setThreads((t) => setChanges(t, threadId, r.repos)),
      // Nothing to read, e.g. the folder is gone: none, rather than still loading.
      () =>
        setThreads((t) => (t.byId[threadId]?.changes === null ? setChanges(t, threadId, []) : t)),
    );
  };

  // Modes are remembered per space; load the stored ones as spaces arrive.
  listeners.add(() => {
    for (const space of state.spaces ?? []) {
      if (space.id in state.newThreadModes) continue;
      const own = AccessMode.safeParse(storage.getItem(permissionKey(space.id))).data;
      const stored = storage.getItem(modeKey(space.id)) as ThreadMode | null;
      set({
        newThreadModes: { ...state.newThreadModes, [space.id]: stored ?? "local" },
        ...(own && { spacePermissions: { ...state.spacePermissions, [space.id]: own } }),
      });
    }
  });

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    checkAgents,
    onTerminal(listener) {
      terminalListeners.add(listener);
      return () => terminalListeners.delete(listener);
    },
    onBrowser(listener) {
      browserListeners.add(listener);
      return () => browserListeners.delete(listener);
    },
    close: () => client.close(),
    request,
    run: (promise) => run(promise),
    clearError: () => set({ requestError: null }),
    selectProfile,
    createProfile: (params) =>
      request("profile.create", params).then((profile) => {
        selectProfile(profile.id);
        return profile;
      }),
    updateProfile: (params) => request("profile.update", params),
    removeProfile: (profileId) =>
      request("profile.remove", { profileId }).then(() => {
        if (state.activeProfileId === profileId) selectProfile(DEFAULT_PROFILE);
      }),
    selectSpace,
    createSpace: (params) =>
      request("space.create", {
        ...params,
        profileId: params.profileId ?? activeProfile(state)?.id,
      }).then((space) => {
        selectSpace(space.id);
        return space;
      }),
    openProject: (path) =>
      request("project.open", { path, profileId: activeProfile(state)?.id }).then((opened) => {
        selectSpace(opened.space.id);
        return opened;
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
      setNewEffort(fitEffort(state.agents, agent, model, state.newThreadEffort));
      withThread((threadId) => run(switchModel(threadId, model, agent)));
    },
    setEffort(effort) {
      setNewEffort(effort);
      withThread((threadId) => run(request("thread.effort", { threadId, effort })));
    },
    startThread(prompt, resume, images = []) {
      const space = activeSpace(state);
      if (!space) return;
      const agent = resume?.agent ?? state.newThreadAgent;
      // Only the agent that wrote a session can resume it.
      const model = agent === state.newThreadAgent ? state.newThreadModel : "default";
      run(
        request("thread.start", {
          spaceId: space.id,
          prompt,
          images,
          mode: newThreadMode(state),
          model,
          effort: fitEffort(state.agents, agent, model, state.newThreadEffort),
          agent,
          permission: newThreadPermission(state),
          planning: state.nextPlanning,
          resume,
        }),
        (r) => {
          set({ nextPermission: null, nextPlanning: false });
          openThread(r.threadId);
        },
      );
    },
    continueWith(agent, prompt) {
      withThread((threadId) => {
        const scheduled = state.threads.byId[threadId]?.scheduled;
        run(
          (scheduled ? request("thread.unschedule", { threadId }) : Promise.resolve())
            .then(() => switchModel(threadId, "default", agent))
            .then(() => request("thread.send", { threadId, prompt })),
        );
      });
    },
    sendMessage: (prompt, images = []) =>
      withThread((threadId) => run(request("thread.send", { threadId, prompt, images }))),
    interrupt: () => withThread((threadId) => run(request("thread.interrupt", { threadId }))),
    answerApproval: (approvalId, decision, reply) =>
      withThread((threadId) =>
        run(request("thread.approve", { threadId, approvalId, decision, ...reply })),
      ),
    setPermission(mode) {
      if (!state.activeThreadId) set({ nextPermission: mode });
      withThread((threadId) => run(request("thread.permission", { threadId, mode })));
    },
    setPlanning(on) {
      if (!state.activeThreadId) set({ nextPlanning: on });
      withThread((threadId) => run(request("thread.planning", { threadId, on })));
    },
    setDefaultPermission(mode) {
      storage.setItem(DEFAULT_PERMISSION_KEY, mode);
      set({ defaultPermission: mode });
    },
    setSpacePermission(spaceId, mode) {
      storage.setItem(permissionKey(spaceId), mode ?? "");
      const { [spaceId]: _, ...others } = state.spacePermissions;
      set({ spacePermissions: mode ? { ...others, [spaceId]: mode } : others });
    },
    approvePlan: () => withThread((threadId) => run(request("thread.approvePlan", { threadId }))),
    listRules: (spaceId) => request("rules.list", { spaceId }).then((r) => r.repos),
    removeRule: (params) => request("rule.remove", params).then(() => {}),
    trustRepo: (path, trusted) => request("repo.trust", { path, trusted }).then(() => {}),
    commit(message) {
      const threadId = state.activeThreadId;
      if (!threadId) return offline();
      set({ requestError: null });
      return request("thread.commit", { threadId, message }).then((r) => r.commits);
    },
    discard: () => withThread((threadId) => run(request("thread.discard", { threadId }))),
  };
}
