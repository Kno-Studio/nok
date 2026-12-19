import type { AgentStatus, RpcResult } from "@nok/contracts";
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
import { applyPush, emptyThreads, markRead, type ThreadsState } from "@/lib/thread-store";

type Repo = RpcResult<"hello">["repo"];

interface DaemonContextValue {
  status: DaemonStatus;
  repo: Repo | null;
  agent: AgentStatus | null;
  threads: ThreadsState;
  activeThreadId: string | null;
  /** Last request that failed, as one line of copy. Cleared on the next action. */
  requestError: string | null;
  openThread: (threadId: string | null) => void;
  startThread: (prompt: string) => void;
  sendMessage: (prompt: string) => void;
  interrupt: () => void;
}

const DaemonContext = createContext<DaemonContextValue | null>(null);

type Action =
  | { type: "push"; msg: Parameters<typeof applyPush>[1]; active: string | null }
  | { type: "read"; threadId: string };

function reducer(state: ThreadsState, action: Action): ThreadsState {
  return action.type === "push"
    ? applyPush(state, action.msg, action.active)
    : markRead(state, action.threadId);
}

/** Owns the socket to the daemon and the client's view of every thread. */
export function DaemonProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<DaemonStatus>("connecting");
  const [repo, setRepo] = useState<Repo | null>(null);
  const [agent, setAgent] = useState<AgentStatus | null>(null);
  const [threads, dispatch] = useReducer(reducer, emptyThreads);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const clientRef = useRef<DaemonClient | null>(null);
  const activeRef = useRef<string | null>(null);
  activeRef.current = activeThreadId;

  useEffect(() => {
    const client = connectDaemon({
      onStatus: setStatus,
      onPush: (msg) => dispatch({ type: "push", msg, active: activeRef.current }),
      onConnect: (c) => {
        c.request("hello", { client: "web" }).then(
          (r) => setRepo(r.repo),
          () => {},
        );
        c.request("agent.status", {}).then(setAgent, () => {});
      },
    });
    clientRef.current = client;
    return () => client.close();
  }, []);

  const call = useCallback(<T,>(promise: Promise<T> | undefined, onOk?: (value: T) => void) => {
    setRequestError(null);
    promise?.then(onOk, (err: Error) => setRequestError(err.message));
  }, []);

  const openThread = useCallback((threadId: string | null) => {
    setActiveThreadId(threadId);
    if (threadId) dispatch({ type: "read", threadId });
  }, []);

  const value = useMemo<DaemonContextValue>(
    () => ({
      status,
      repo,
      agent,
      threads,
      activeThreadId,
      requestError,
      openThread,
      startThread: (prompt) =>
        call(clientRef.current?.request("thread.start", { prompt }), (r) => openThread(r.threadId)),
      sendMessage: (prompt) => {
        if (activeThreadId) {
          call(clientRef.current?.request("thread.send", { threadId: activeThreadId, prompt }));
        }
      },
      interrupt: () => {
        if (activeThreadId) {
          call(clientRef.current?.request("thread.interrupt", { threadId: activeThreadId }));
        }
      },
    }),
    [status, repo, agent, threads, activeThreadId, requestError, openThread, call],
  );

  return <DaemonContext.Provider value={value}>{children}</DaemonContext.Provider>;
}

export function useDaemon(): DaemonContextValue {
  const value = useContext(DaemonContext);
  if (!value) throw new Error("useDaemon must be used inside <DaemonProvider>");
  return value;
}
