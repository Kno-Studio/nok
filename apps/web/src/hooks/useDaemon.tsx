import type {
  AgentStatus,
  ApprovalDecision,
  Commit,
  RepoInfo,
  RpcParams,
  Space,
  ThreadMode,
  ThreadPush,
} from "@nok/contracts";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { connectDaemon, type DaemonClient, type DaemonStatus } from "@/lib/daemon-client";
import {
  applyPush,
  emptyThreads,
  fromSnapshot,
  markRead,
  setChanges,
  type ThreadsState,
} from "@/lib/thread-store";

const ACTIVE_SPACE_KEY = "nok.activeSpace";
const modeKey = (spaceId: string) => `nok.threadMode.${spaceId}`;
const MODEL_KEY = "nok.model";
/** New threads start on Sonnet: Opus burns through a plan's limits fast. */
const FIRST_MODEL = "sonnet";

interface DaemonContextValue {
  status: DaemonStatus;
  agent: AgentStatus | null;
  /** null until the first list arrives. */
  spaces: Space[] | null;
  activeSpace: Space | null;
  threads: ThreadsState;
  activeThreadId: string | null;
  /** Last request that failed, as one line of copy. Cleared on the next action. */
  requestError: string | null;
  selectSpace: (spaceId: string) => void;
  /** Space requests reject with the daemon's message, for the dialog to show inline. */
  createSpace: (params: RpcParams<"space.create">) => Promise<Space>;
  updateSpace: (params: RpcParams<"space.update">) => Promise<Space>;
  removeSpace: (spaceId: string) => void;
  inspectRepo: (path: string) => Promise<RepoInfo>;
  suggestRepos: () => Promise<RepoInfo[]>;
  openThread: (threadId: string | null) => void;
  /** The mode a new thread in the active space starts in; remembered per space. */
  newThreadMode: ThreadMode;
  setNewThreadMode: (mode: ThreadMode) => void;
  /** The model new threads start on; remembered across threads. */
  newThreadModel: string;
  /** Picks the model for new threads, or switches the open thread's next turn. */
  setModel: (model: string) => void;
  startThread: (prompt: string) => void;
  /** Rejects with the daemon's message, for the commit field to show inline. */
  commit: (message: string) => Promise<Commit[]>;
  discard: () => void;
  sendMessage: (prompt: string) => void;
  interrupt: () => void;
  answerApproval: (approvalId: string, decision: ApprovalDecision) => void;
}

type RpcResultChanges = Parameters<typeof setChanges>[2];

const DaemonContext = createContext<DaemonContextValue | null>(null);

type Action =
  | { type: "push"; msg: ThreadPush; active: string | null }
  | {
      type: "snapshot";
      pushes: ThreadPush[];
      seq: number;
      buffered: ThreadPush[];
      active: string | null;
    }
  | { type: "read"; threadId: string }
  | { type: "changes"; threadId: string; repos: RpcResultChanges };

function reducer(state: ThreadsState, action: Action): ThreadsState {
  switch (action.type) {
    case "push":
      return applyPush(state, action.msg, action.active);
    case "snapshot":
      // Pushes that arrived while the snapshot was on its way; applyPush skips any it covers.
      return action.buffered.reduce(
        (acc, msg) => applyPush(acc, msg, action.active),
        fromSnapshot(action.pushes, action.seq),
      );
    case "read":
      return markRead(state, action.threadId);
    case "changes":
      return setChanges(state, action.threadId, action.repos);
  }
}

const offline = () => Promise.reject(new Error("Not connected to the Nok daemon."));

/** Owns the socket to the daemon and the client's view of spaces and threads. */
export function DaemonProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<DaemonStatus>("connecting");
  const [agent, setAgent] = useState<AgentStatus | null>(null);
  const [spaces, setSpaces] = useState<Space[] | null>(null);
  const [activeSpaceId, setActiveSpaceId] = useState<string | null>(() =>
    localStorage.getItem(ACTIVE_SPACE_KEY),
  );
  const [threads, dispatch] = useReducer(reducer, emptyThreads);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [modes, setModes] = useState<Record<string, ThreadMode>>({});
  const clientRef = useRef<DaemonClient | null>(null);
  const activeRef = useRef<string | null>(null);
  activeRef.current = activeThreadId;

  useEffect(() => {
    // Between (re)connecting and the snapshot arriving, live pushes wait here.
    let buffer: ThreadPush[] | null = null;
    const client = connectDaemon({
      onStatus: setStatus,
      onPush: (msg) => {
        if (buffer) buffer.push(msg);
        else dispatch({ type: "push", msg, active: activeRef.current });
      },
      onSpaces: setSpaces,
      onConnect: (c) => {
        buffer = [];
        c.request("threads.snapshot", {}).then(
          ({ pushes, seq }) => {
            dispatch({
              type: "snapshot",
              pushes,
              seq,
              buffered: buffer ?? [],
              active: activeRef.current,
            });
            buffer = null;
          },
          () => {
            buffer = null;
          },
        );
        c.request("spaces.list", {}).then(
          (r) => setSpaces(r.spaces),
          () => {},
        );
        c.request("agent.status", {}).then(setAgent, () => {});
      },
    });
    clientRef.current = client;
    return () => client.close();
  }, []);

  // A remembered space that no longer exists falls back to the first one.
  const activeSpace = spaces?.find((s) => s.id === activeSpaceId) ?? spaces?.[0] ?? null;

  const selectSpace = useCallback((spaceId: string) => {
    setActiveSpaceId(spaceId);
    localStorage.setItem(ACTIVE_SPACE_KEY, spaceId);
    setActiveThreadId(null);
  }, []);

  const call = useCallback(<T,>(promise: Promise<T> | undefined, onOk?: (value: T) => void) => {
    setRequestError(null);
    promise?.then(onOk, (err: Error) => setRequestError(err.message));
  }, []);

  const openThread = useCallback((threadId: string | null) => {
    setActiveThreadId(threadId);
    if (!threadId) return;
    dispatch({ type: "read", threadId });
    // Changes aren't kept across daemon restarts; read them fresh from disk.
    clientRef.current?.request("thread.changes", { threadId }).then(
      (r) => dispatch({ type: "changes", threadId, repos: r.repos }),
      () => {},
    );
  }, []);

  const [newThreadModel, setNewThreadModel] = useState(
    () => localStorage.getItem(MODEL_KEY) ?? FIRST_MODEL,
  );

  const newThreadMode: ThreadMode = activeSpace
    ? (modes[activeSpace.id] ??
      (localStorage.getItem(modeKey(activeSpace.id)) as ThreadMode | null) ??
      "local")
    : "local";

  const value = useMemo<DaemonContextValue>(() => {
    const client = () => clientRef.current;
    return {
      status,
      agent,
      spaces,
      activeSpace,
      threads,
      activeThreadId,
      requestError,
      selectSpace,
      createSpace: (params) =>
        (client()?.request("space.create", params) ?? offline()).then((space) => {
          selectSpace(space.id);
          return space;
        }),
      updateSpace: (params) => client()?.request("space.update", params) ?? offline(),
      removeSpace: (spaceId) => call(client()?.request("space.remove", { spaceId })),
      inspectRepo: (path) => client()?.request("repo.inspect", { path }) ?? offline(),
      suggestRepos: () =>
        (client()?.request("repos.suggest", {}) ?? offline()).then((r) => r.repos),
      openThread,
      newThreadMode,
      setNewThreadMode: (mode) => {
        if (!activeSpace) return;
        localStorage.setItem(modeKey(activeSpace.id), mode);
        setModes((m) => ({ ...m, [activeSpace.id]: mode }));
      },
      newThreadModel,
      setModel: (model) => {
        localStorage.setItem(MODEL_KEY, model);
        setNewThreadModel(model);
        if (activeThreadId) {
          call(client()?.request("thread.model", { threadId: activeThreadId, model }));
        }
      },
      startThread: (prompt) => {
        if (!activeSpace) return;
        call(
          client()?.request("thread.start", {
            spaceId: activeSpace.id,
            prompt,
            mode: newThreadMode,
            model: newThreadModel,
          }),
          (r) => openThread(r.threadId),
        );
      },
      commit: (message) => {
        if (!activeThreadId) return offline();
        setRequestError(null);
        return (
          client()?.request("thread.commit", { threadId: activeThreadId, message }) ?? offline()
        ).then((r) => r.commits);
      },
      discard: () => {
        if (activeThreadId) {
          call(client()?.request("thread.discard", { threadId: activeThreadId }));
        }
      },
      sendMessage: (prompt) => {
        if (activeThreadId) {
          call(client()?.request("thread.send", { threadId: activeThreadId, prompt }));
        }
      },
      interrupt: () => {
        if (activeThreadId) {
          call(client()?.request("thread.interrupt", { threadId: activeThreadId }));
        }
      },
      answerApproval: (approvalId, decision) => {
        if (activeThreadId) {
          call(
            client()?.request("thread.approve", {
              threadId: activeThreadId,
              approvalId,
              decision,
            }),
          );
        }
      },
    };
  }, [
    status,
    agent,
    spaces,
    activeSpace,
    threads,
    activeThreadId,
    requestError,
    selectSpace,
    openThread,
    call,
    newThreadMode,
    newThreadModel,
  ]);

  return <DaemonContext.Provider value={value}>{children}</DaemonContext.Provider>;
}

export function useDaemon(): DaemonContextValue {
  const value = useContext(DaemonContext);
  if (!value) throw new Error("useDaemon must be used inside <DaemonProvider>");
  return value;
}
