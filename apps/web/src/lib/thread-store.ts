import type {
  AgentEvent,
  Approval,
  Commit,
  RepoChanges,
  ThreadMode,
  ThreadPush,
  ThreadRepo,
  ThreadStatus,
} from "@nok/contracts";

export interface ToolResultView {
  output: string;
  isError: boolean;
  denied: boolean;
  /** The turn ended before the tool reported back. */
  stopped?: boolean;
}

export interface ToolCallView {
  id: string;
  name: string;
  input: unknown;
  parentToolUseId: string | null;
  result?: ToolResultView;
}

export type TranscriptItem =
  | { kind: "user"; id: string; text: string }
  | { kind: "assistant"; id: string; text: string; streaming: boolean }
  | { kind: "tools"; id: string; calls: ToolCallView[] }
  | { kind: "approval"; id: string; approval: Approval }
  | { kind: "error"; id: string; message: string };

export interface ThreadState {
  id: string;
  /** The space it runs in; null for a thread from before spaces, until one adopts it. */
  spaceId: string | null;
  title: string;
  status: ThreadStatus;
  turnStartedAt: number | null;
  /** Set when a turn ends; cleared when the user opens the thread. */
  unread: boolean;
  items: TranscriptItem[];
  mode: ThreadMode;
  /** The model the next turn uses; `default` leaves it to the agent. */
  model: string;
  /** Where the thread works; empty until its first turn sets up. */
  repos: ThreadRepo[];
  /** Uncommitted changes per repo; null until the daemon reports them. */
  changes: RepoChanges[] | null;
  /** The thread's latest commit, one sha per repo. */
  lastCommit: Commit[] | null;
}

export interface ThreadsState {
  order: string[];
  byId: Record<string, ThreadState>;
  /** The last daemon push applied; older or repeated pushes are skipped. */
  seq: number;
}

export const emptyThreads: ThreadsState = { order: [], byId: {}, seq: 0 };

function newThread(id: string): ThreadState {
  return {
    id,
    spaceId: null,
    title: "New thread",
    status: "running",
    turnStartedAt: null,
    unread: false,
    items: [],
    mode: "local",
    model: "default",
    repos: [],
    changes: null,
    lastCommit: null,
  };
}

/** Index of the assistant message with this id in the current turn (after the last user message). */
function findInTurn(items: TranscriptItem[], messageId: string): number {
  let start = 0;
  for (let i = items.length - 1; i >= 0; i--) {
    if (items[i]?.kind === "user") {
      start = i + 1;
      break;
    }
  }
  for (let i = start; i < items.length; i++) {
    const it = items[i];
    if (it?.kind === "assistant" && it.id === messageId) return i;
  }
  return -1;
}

function applyEvent(thread: ThreadState, event: AgentEvent): ThreadState {
  const items = thread.items;
  const last = items.at(-1);
  switch (event.type) {
    case "message": {
      if (event.role === "user") {
        const title =
          thread.items.length === 0 ? event.text.split("\n")[0]?.slice(0, 80) : undefined;
        return {
          ...thread,
          title: title ?? thread.title,
          items: [...items, { kind: "user", id: event.messageId, text: event.text }],
        };
      }
      const index = findInTurn(items, event.messageId);
      const item: TranscriptItem = {
        kind: "assistant",
        id: event.messageId,
        text: event.text,
        streaming: false,
      };
      return index === -1
        ? { ...thread, items: [...items, item] }
        : { ...thread, items: items.map((it, i) => (i === index ? item : it)) };
    }
    case "message_delta": {
      const index = findInTurn(items, event.messageId);
      if (index === -1) {
        return {
          ...thread,
          items: [
            ...items,
            { kind: "assistant", id: event.messageId, text: event.text, streaming: true },
          ],
        };
      }
      return {
        ...thread,
        items: items.map((it, i) =>
          i === index && it.kind === "assistant" ? { ...it, text: it.text + event.text } : it,
        ),
      };
    }
    case "tool_call": {
      const call: ToolCallView = {
        id: event.toolCallId,
        name: event.name,
        input: event.input,
        parentToolUseId: event.parentToolUseId,
      };
      if (last?.kind === "tools") {
        return {
          ...thread,
          items: [...items.slice(0, -1), { ...last, calls: [...last.calls, call] }],
        };
      }
      return {
        ...thread,
        // Position keeps the key unique even if a provider reuses ids across turns.
        items: [
          ...items,
          { kind: "tools", id: `tools-${items.length}-${event.toolCallId}`, calls: [call] },
        ],
      };
    }
    case "tool_result": {
      const result = { output: event.output, isError: event.isError, denied: event.denied };
      return {
        ...thread,
        items: items.map((it) =>
          it.kind === "tools" && it.calls.some((c) => c.id === event.toolCallId)
            ? {
                ...it,
                calls: it.calls.map((c) => (c.id === event.toolCallId ? { ...c, result } : c)),
              }
            : it,
        ),
      };
    }
    case "error":
      return {
        ...thread,
        items: [...items, { kind: "error", id: `err-${items.length}`, message: event.message }],
      };
    case "done":
      return {
        ...thread,
        items: items.map((it) => {
          if (it.kind === "assistant" && it.streaming) return { ...it, streaming: false };
          if (it.kind === "tools" && it.calls.some((c) => !c.result)) {
            const stopped: ToolResultView = {
              output: "",
              isError: false,
              denied: false,
              stopped: true,
            };
            return {
              ...it,
              calls: it.calls.map((c) => (c.result ? c : { ...c, result: stopped })),
            };
          }
          return it;
        }),
      };
    default:
      return thread;
  }
}

function applyToThread(
  thread: ThreadState,
  msg: ThreadPush,
  activeThreadId?: string | null,
): ThreadState {
  switch (msg.kind) {
    case "event":
      return applyEvent(thread, msg.event);
    case "thread_space":
      return { ...thread, spaceId: msg.spaceId };
    case "thread_workspace":
      return { ...thread, mode: msg.mode, repos: msg.repos };
    case "thread_model":
      return { ...thread, model: msg.model };
    case "thread_changes":
      return { ...thread, changes: msg.repos };
    case "thread_committed":
      return { ...thread, lastCommit: msg.commits };
    case "thread_status":
      return {
        ...thread,
        status: msg.status,
        turnStartedAt: msg.turnStartedAt,
        unread:
          (msg.status === "idle" || msg.status === "failed") && msg.threadId !== activeThreadId,
      };
    case "approval_requested":
      return {
        ...thread,
        items: [...thread.items, { kind: "approval", id: msg.approval.id, approval: msg.approval }],
      };
    case "approval_resolved":
      // Once answered, the tool row shows the outcome; the approval row goes away.
      return {
        ...thread,
        items: thread.items.filter((it) => !(it.kind === "approval" && it.id === msg.approvalId)),
      };
  }
}

/** Folds one daemon push into the client's thread state. Pure, so it's easy to test. */
export function applyPush(
  state: ThreadsState,
  msg: ThreadPush,
  activeThreadId?: string | null,
): ThreadsState {
  if (msg.seq <= state.seq) return state;
  const existing = state.byId[msg.threadId];
  const next = applyToThread(existing ?? newThread(msg.threadId), msg, activeThreadId);
  return {
    order: existing ? state.order : [msg.threadId, ...state.order],
    byId: { ...state.byId, [msg.threadId]: next },
    seq: msg.seq,
  };
}

/**
 * Rebuilds every thread from a daemon snapshot. Nothing comes back unread: after a reload
 * there's no telling what the user already saw.
 */
export function fromSnapshot(pushes: ThreadPush[], seq: number): ThreadsState {
  // Passing each push's own thread as "active" keeps applyPush from marking it unread.
  const state = pushes.reduce((acc, push) => applyPush(acc, push, push.threadId), emptyThreads);
  return { ...state, seq };
}

/** The approval a thread is waiting on, if any (oldest first). */
export function pendingApproval(thread: ThreadState): Approval | undefined {
  const item = thread.items.find((it) => it.kind === "approval");
  return item?.kind === "approval" ? item.approval : undefined;
}

/** Puts a change list read on demand (thread.changes) onto the thread. */
export function setChanges(
  state: ThreadsState,
  threadId: string,
  repos: RepoChanges[],
): ThreadsState {
  const thread = state.byId[threadId];
  if (!thread) return state;
  return { ...state, byId: { ...state.byId, [threadId]: { ...thread, changes: repos } } };
}

/** Number of changed files across the thread's repos. */
export function changeCount(thread: ThreadState): number {
  return thread.changes?.reduce((n, r) => n + r.files.length, 0) ?? 0;
}

export function markRead(state: ThreadsState, threadId: string): ThreadsState {
  const thread = state.byId[threadId];
  if (!thread?.unread) return state;
  return { ...state, byId: { ...state.byId, [threadId]: { ...thread, unread: false } } };
}
