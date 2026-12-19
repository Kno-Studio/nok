import type {
  AgentStatus,
  ApprovalDecision,
  RepoInfo,
  RpcParams,
  Space,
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
  type ThreadsState,
} from "@/lib/thread-store";

const ACTIVE_SPACE_KEY = "nok.activeSpace";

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
  startThread: (prompt: string) => void;
  sendMessage: (prompt: string) => void;
  interrupt: () => void;
  answerApproval: (approvalId: string, decision: ApprovalDecision) => void;
}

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
  | { type: "read"; threadId: string };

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
    if (threadId) dispatch({ type: "read", threadId });
  }, []);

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
      startThread: (prompt) => {
        if (!activeSpace) return;
        call(client()?.request("thread.start", { spaceId: activeSpace.id, prompt }), (r) =>
          openThread(r.threadId),
        );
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
  ]);

  return <DaemonContext.Provider value={value}>{children}</DaemonContext.Provider>;
}

export function useDaemon(): DaemonContextValue {
  const value = useContext(DaemonContext);
  if (!value) throw new Error("useDaemon must be used inside <DaemonProvider>");
  return value;
}
