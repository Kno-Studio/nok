import type { AgentEvent, ServerMessage, ThreadStatus } from "@nok/contracts";

export interface ToolCallView {
  id: string;
  name: string;
  input: unknown;
  parentToolUseId: string | null;
  result?: { output: string; isError: boolean; denied: boolean };
}

export type TranscriptItem =
  | { kind: "user"; id: string; text: string }
  | { kind: "assistant"; id: string; text: string; streaming: boolean }
  | { kind: "tools"; id: string; calls: ToolCallView[] }
  | { kind: "error"; id: string; message: string };

export interface ThreadState {
  id: string;
  title: string;
  status: ThreadStatus;
  turnStartedAt: number | null;
  /** Set when a turn ends; cleared when the user opens the thread. */
  unread: boolean;
  items: TranscriptItem[];
}

export interface ThreadsState {
  order: string[];
  byId: Record<string, ThreadState>;
}

export const emptyThreads: ThreadsState = { order: [], byId: {} };

type Push = Extract<ServerMessage, { kind: "event" | "thread_status" }>;

function newThread(id: string): ThreadState {
  return {
    id,
    title: "New thread",
    status: "running",
    turnStartedAt: null,
    unread: false,
    items: [],
  };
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
      const index = items.findIndex((i) => i.kind === "assistant" && i.id === event.messageId);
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
      const index = items.findIndex((i) => i.kind === "assistant" && i.id === event.messageId);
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
        items: [...items, { kind: "tools", id: `tools-${event.toolCallId}`, calls: [call] }],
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
        items: items.map((it) =>
          it.kind === "assistant" && it.streaming ? { ...it, streaming: false } : it,
        ),
      };
    default:
      return thread;
  }
}

/** Folds one daemon push into the client's thread state. Pure, so it's easy to test. */
export function applyPush(
  state: ThreadsState,
  msg: Push,
  activeThreadId?: string | null,
): ThreadsState {
  const existing = state.byId[msg.threadId];
  const thread = existing ?? newThread(msg.threadId);
  const next =
    msg.kind === "event"
      ? applyEvent(thread, msg.event)
      : {
          ...thread,
          status: msg.status,
          turnStartedAt: msg.turnStartedAt,
          unread: msg.status !== "running" && msg.threadId !== activeThreadId,
        };
  return {
    order: existing ? state.order : [msg.threadId, ...state.order],
    byId: { ...state.byId, [msg.threadId]: next },
  };
}

export function markRead(state: ThreadsState, threadId: string): ThreadsState {
  const thread = state.byId[threadId];
  if (!thread?.unread) return state;
  return { ...state, byId: { ...state.byId, [threadId]: { ...thread, unread: false } } };
}
