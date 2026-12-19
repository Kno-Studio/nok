import type { AgentStatus, ApprovalDecision, RpcResult, ThreadPush } from "@nok/contracts";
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
    // Between (re)connecting and the snapshot arriving, live pushes wait here.
    let buffer: ThreadPush[] | null = null;
    const client = connectDaemon({
      onStatus: setStatus,
      onPush: (msg) => {
        if (buffer) buffer.push(msg);
        else dispatch({ type: "push", msg, active: activeRef.current });
      },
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
      answerApproval: (approvalId, decision) => {
        if (activeThreadId) {
          call(
            clientRef.current?.request("thread.approve", {
              threadId: activeThreadId,
              approvalId,
              decision,
            }),
          );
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
