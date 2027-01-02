import {
  type AccessMode,
  type AgentEvent,
  type AgentId,
  type AgentQuestion,
  type Approval,
  accessOf,
  type Commit,
  DEFAULT_AGENT,
  type Effort,
  type LimitWindow,
  type LineCount,
  type PlanStep,
  type RepoChanges,
  type ThreadHead,
  type ThreadMode,
  type ThreadPush,
  type ThreadRepo,
  type ThreadStatus,
} from "@nok/contracts";
import { createdPulls } from "./pulls.ts";

export type RateLimitView = Omit<Extract<AgentEvent, { type: "rate_limit" }>, "type">;

export interface ToolResultView {
  output: string;
  isError: boolean;
  denied: boolean;
  stopped?: boolean;
}

export interface ToolCallView {
  id: string;
  name: string;
  input: unknown;
  parentToolUseId: string | null;
  result?: ToolResultView;
  /** Files it changed, as the daemon saw them; counts come only with a command's. */
  edits?: { path: string; counts: LineCount | null }[];
}

export type TranscriptItem =
  /**
   * `workedMs` is how long the turn it started took, once that has ended. `planned` means that
   * turn was in Plan mode.
   */
  | {
      kind: "user";
      id: string;
      text: string;
      images: string[];
      at: number | null;
      workedMs?: number;
      planned?: boolean;
    }
  | {
      kind: "assistant";
      id: string;
      text: string;
      streaming: boolean;
      /** To answer with the next message. */
      questions?: AgentQuestion[];
    }
  | { kind: "tools"; id: string; calls: ToolCallView[] }
  | { kind: "approval"; id: string; approval: Approval }
  /** What the user said when they answered one. */
  | { kind: "reply"; id: string; text: string; declined: boolean }
  | { kind: "error"; id: string; message: string }
  | { kind: "resumed"; id: string; agent: AgentId; updatedAt: number }
  | { kind: "switched"; id: string; agent: AgentId; from: AgentId }
  | { kind: "plan"; id: string };

export interface ThreadState {
  id: string;
  spaceId: string | null;
  /** Set when an agent started it: the thread it belongs to and the call that started it. */
  parent: { id: string; toolCallId: string; canStop: boolean } | null;
  title: string;
  status: ThreadStatus;
  turnStartedAt: number | null;
  unread: boolean;
  /** The last push its transcript includes. Null until it's loaded: `items` isn't all of it. */
  loadedTo: number | null;
  items: TranscriptItem[];
  mode: ThreadMode;
  permission: AccessMode;
  planning: boolean;
  model: string;
  /** Null leaves it to the agent. */
  effort: Effort | null;
  agent: AgentId;
  /** Who runs the current turn. `agent` may already be the one chosen to follow it. */
  turnAgent: AgentId | null;
  repos: ThreadRepo[];
  changes: RepoChanges[] | null;
  lastCommit: Commit[] | null;
  plan: PlanStep[] | null;
  limit: RateLimitView | null;
  /** Added up over the thread's turns. Input counts what the agent read from its cache too. */
  tokens: { input: number; output: number };
  scheduled: { at: number; prompt: string } | null;
  statusAt: number | null;
  /** Pull requests from before it was loaded; see `createdPulls`. */
  pulls: string[];
}

export interface ThreadsState {
  order: string[];
  byId: Record<string, ThreadState>;
  seq: number;
  /** Each agent's plan limits, as last reported. */
  usage: Partial<Record<AgentId, LimitWindow[]>>;
}

export const emptyThreads: ThreadsState = { order: [], byId: {}, seq: 0, usage: {} };

function newThread(id: string): ThreadState {
  return {
    id,
    spaceId: null,
    parent: null,
    title: "New thread",
    status: "running",
    turnStartedAt: null,
    unread: false,
    loadedTo: 0,
    items: [],
    mode: "local",
    permission: "supervised",
    planning: false,
    model: "default",
    effort: null,
    agent: DEFAULT_AGENT,
    turnAgent: null,
    repos: [],
    changes: null,
    lastCommit: null,
    plan: null,
    limit: null,
    tokens: { input: 0, output: 0 },
    scheduled: null,
    statusAt: null,
    pulls: [],
  };
}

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
          thread.items.length === 0
            ? event.text.split("\n")[0]?.slice(0, 80) || "Image"
            : undefined;
        return {
          ...thread,
          title: title ?? thread.title,
          items: [
            ...items,
            {
              kind: "user",
              id: event.messageId,
              text: event.text,
              images: event.images ?? [],
              at: thread.turnStartedAt,
              ...(thread.planning && { planned: true }),
            },
          ],
        };
      }
      const index = findInTurn(items, event.messageId);
      const item: TranscriptItem = {
        kind: "assistant",
        id: event.messageId,
        text: event.text,
        streaming: false,
        ...(event.questions && { questions: event.questions }),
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
    case "file_edit": {
      const edit = { path: event.path, counts: event.counts ?? null };
      const at = items.findLastIndex(
        (it) => it.kind === "tools" && it.calls.some((c) => c.id === event.toolCallId),
      );
      return {
        ...thread,
        items: items.map((it, i) =>
          i === at && it.kind === "tools"
            ? {
                ...it,
                calls: it.calls.map((c) =>
                  c.id === event.toolCallId ? { ...c, edits: [...(c.edits ?? []), edit] } : c,
                ),
              }
            : it,
        ),
      };
    }
    case "plan":
      return {
        ...thread,
        plan: event.steps,
        items: items.some((it) => it.kind === "plan")
          ? items
          : [...items, { kind: "plan", id: `plan-${items.length}` }],
      };
    case "usage":
      return {
        ...thread,
        tokens: {
          input: thread.tokens.input + event.inputTokens,
          output: thread.tokens.output + event.outputTokens,
        },
      };
    case "rate_limit": {
      const { type: _, ...limit } = event;
      return { ...thread, limit };
    }
    case "error":
      return {
        ...thread,
        items: [...items, { kind: "error", id: `err-${items.length}`, message: event.message }],
      };
    case "done": {
      const asked = items.findLastIndex((it) => it.kind === "user");
      return {
        ...thread,
        items: items.map((it, i) => {
          if (it.kind === "user" && i === asked && event.reason !== "completed") {
            return { ...it, planned: false };
          }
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
    }
    default:
      return thread;
  }
}

/** A plan waits for a yes only if the last turn made one: Plan can be switched on after any turn. */
export function planReady({ planning, status, items }: ThreadState): boolean {
  const last = items.findLast((it) => it.kind === "user");
  return planning && status === "idle" && last?.kind === "user" && last.planned === true;
}

function withWorked(items: TranscriptItem[], workedMs: number): TranscriptItem[] {
  const at = items.findLastIndex((it) => it.kind === "user");
  return items.map((it, i) => (i === at && it.kind === "user" ? { ...it, workedMs } : it));
}

function withSwitch(thread: ThreadState, from: AgentId, agent: AgentId, seq: number): ThreadState {
  if (from === agent) return thread;
  return {
    ...thread,
    items: [...thread.items, { kind: "switched", id: `switched-${seq}`, agent, from }],
  };
}

/** Everything from before one of the user's messages. */
function itemsBefore(items: TranscriptItem[], messageId: string): TranscriptItem[] {
  const at = items.findIndex((it) => it.kind === "user" && it.id === messageId);
  return at === -1 ? items : items.slice(0, at);
}

function forkOf(
  from: ThreadState | undefined,
  msg: Extract<ThreadPush, { kind: "thread_forked" }>,
): ThreadState {
  const source = from ?? newThread(msg.threadId);
  return {
    ...source,
    id: msg.threadId,
    title: msg.title,
    status: "idle",
    turnAgent: null,
    turnStartedAt: null,
    unread: false,
    loadedTo: from && from.loadedTo !== null ? msg.seq : null,
    items: itemsBefore(source.items, msg.messageId),
    plan: msg.plan,
    limit: null,
    lastCommit: null,
    tokens: { input: 0, output: 0 },
    scheduled: null,
    statusAt: msg.at,
    pulls: [],
  };
}

function applyToThread(
  thread: ThreadState,
  msg: ThreadPush,
  activeThreadId?: string | null,
): ThreadState {
  switch (msg.kind) {
    case "event":
      return applyEvent(thread, msg.event);
    case "thread_parent":
      return {
        ...thread,
        parent: { id: msg.parentId, toolCallId: msg.toolCallId, canStop: msg.canStop },
      };
    case "thread_space":
      return { ...thread, spaceId: msg.spaceId };
    case "thread_workspace":
      return { ...thread, mode: msg.mode, repos: msg.repos };
    case "thread_model":
      return { ...thread, model: msg.model };
    case "thread_effort":
      return { ...thread, effort: msg.effort };
    case "thread_permission":
      return { ...thread, ...accessOf(msg) };
    case "thread_agent":
      // While one works, the notice waits for its turn to end.
      if (msg.from === null || thread.turnAgent) return { ...thread, agent: msg.agent };
      return { ...withSwitch(thread, msg.from, msg.agent, msg.seq), agent: msg.agent };
    case "thread_resumed":
      return {
        ...thread,
        title: msg.title,
        items: [
          ...thread.items,
          {
            kind: "resumed",
            id: `resumed-${msg.sessionId}`,
            agent: msg.agent,
            updatedAt: msg.updatedAt,
          },
        ],
      };
    case "thread_renamed":
      return { ...thread, title: msg.title };
    case "thread_scheduled":
      return {
        ...thread,
        scheduled: msg.at && msg.prompt ? { at: msg.at, prompt: msg.prompt } : null,
      };
    case "thread_rewound":
      return { ...thread, items: itemsBefore(thread.items, msg.messageId), plan: msg.plan };
    case "thread_forked":
    case "thread_deleted":
      return thread;
    case "thread_changes":
      return { ...thread, changes: msg.repos };
    case "thread_committed":
      return { ...thread, lastCommit: msg.commits };
    case "thread_status": {
      const working = msg.status === "running" || msg.status === "waiting";
      const { turnAgent, agent } = thread;
      const items =
        msg.workedMs === undefined ? thread.items : withWorked(thread.items, msg.workedMs);
      const next = { ...thread, items };
      return {
        ...(turnAgent && !working ? withSwitch(next, turnAgent, agent, msg.seq) : next),
        turnAgent: working ? (turnAgent ?? agent) : null,
        status: msg.status,
        turnStartedAt: msg.turnStartedAt,
        statusAt: msg.at ?? thread.statusAt,
        unread:
          thread.parent === null &&
          (msg.status === "idle" || msg.status === "failed" || msg.status === "paused") &&
          msg.threadId !== activeThreadId,
      };
    }
    case "approval_requested":
      return {
        ...thread,
        items: [...thread.items, { kind: "approval", id: msg.approval.id, approval: msg.approval }],
      };
    case "approval_resolved":
      // Once answered, the tool row shows the outcome; only the user's own words stay.
      return {
        ...thread,
        items: thread.items.flatMap((it): TranscriptItem[] => {
          if (it.kind !== "approval" || it.id !== msg.approvalId) return [it];
          const { reply, decision } = msg;
          return reply
            ? [{ kind: "reply", id: it.id, text: reply, declined: decision === "deny" }]
            : [];
        }),
      };
  }
}

/** One report may name only some of the windows, so the others keep what was last said. */
function mergeWindows(before: LimitWindow[] = [], now: LimitWindow[] = []): LimitWindow[] {
  const names = new Set(now.map((w) => w.window));
  return [...before.filter((w) => w.window !== null && !names.has(w.window)), ...now];
}

/** Plan limits from two places, where `now` was reported last. */
export function mergeUsage(
  before: ThreadsState["usage"],
  now: ThreadsState["usage"],
): ThreadsState["usage"] {
  const agents = Object.entries(now);
  return {
    ...before,
    ...Object.fromEntries(agents.map(([id, limits]) => [id, mergeWindows(before[id], limits)])),
  };
}

function windowsOf({ window, usedPercent, resetsAt, windows }: RateLimitView): LimitWindow[] {
  return windows?.length ? windows : [{ window, usedPercent, resetsAt }];
}

export function applyPush(
  state: ThreadsState,
  msg: ThreadPush,
  activeThreadId?: string | null,
): ThreadsState {
  if (msg.seq <= state.seq) return state;
  if (msg.kind === "thread_deleted") {
    const { [msg.threadId]: _, ...byId } = state.byId;
    return { ...state, byId, order: state.order.filter((id) => id !== msg.threadId), seq: msg.seq };
  }
  const existing = state.byId[msg.threadId];
  if (existing && msg.seq <= (existing.loadedTo ?? 0)) return state;
  const next =
    msg.kind === "thread_forked"
      ? forkOf(state.byId[msg.fromId], msg)
      : applyToThread(existing ?? newThread(msg.threadId), msg, activeThreadId);
  const reporter = next.turnAgent ?? next.agent;
  const usage =
    msg.kind === "event" && msg.event.type === "rate_limit" && next.limit
      ? {
          ...state.usage,
          [reporter]: mergeWindows(state.usage[reporter], windowsOf(next.limit)),
        }
      : state.usage;
  return {
    order: existing ? state.order : [msg.threadId, ...state.order],
    byId: { ...state.byId, [msg.threadId]: next },
    seq: msg.seq,
    usage,
  };
}

export function headOf(thread: ThreadState): ThreadHead {
  const { id, spaceId, parent, title, status, turnStartedAt, statusAt, mode, permission } = thread;
  const { planning, model, effort, agent, turnAgent, repos, tokens, scheduled } = thread;
  return {
    id,
    spaceId,
    parent,
    title,
    status,
    turnStartedAt,
    statusAt,
    mode,
    permission,
    planning,
    model,
    effort,
    agent,
    turnAgent,
    repos,
    tokens,
    scheduled,
    pulls: createdPulls(thread),
  };
}

/**
 * Every thread, still without its transcript. None is unread: after a reload there's no telling
 * what the user already saw.
 */
export function fromHeads(
  heads: ThreadHead[],
  usage: ThreadsState["usage"],
  seq: number,
): ThreadsState {
  return {
    order: heads.map((h) => h.id),
    byId: Object.fromEntries(
      heads.map((h) => [h.id, { ...newThread(h.id), ...h, loadedTo: null }]),
    ),
    seq,
    usage,
  };
}

/** Applies pushes from the start, with nothing coming out unread. */
export function replay(pushes: ThreadPush[]): ThreadsState {
  // Passing each push's own thread as "active" keeps applyPush from marking it unread.
  return pushes.reduce((acc, push) => applyPush(acc, push, push.threadId), {
    ...emptyThreads,
    seq: -1,
  });
}

/** Rebuilds one thread from its pushes and those it was forked from. */
export const readThread = (pushes: ThreadPush[], threadId: string): ThreadState | undefined =>
  replay(pushes).byId[threadId];

/** Gives a listed thread its transcript. `missed` came in while it was being loaded. */
export function withTranscript(
  state: ThreadsState,
  threadId: string,
  { pushes, seq }: { pushes: ThreadPush[]; seq: number },
  missed: ThreadPush[] = [],
): ThreadsState {
  const listed = state.byId[threadId];
  const later = missed.filter((p) => p.seq > seq);
  const read = listed && readThread([...pushes, ...later], threadId);
  if (!read) return state;
  const thread = {
    ...read,
    unread: listed.unread,
    changes: read.changes ?? listed.changes,
    loadedTo: later.at(-1)?.seq ?? seq,
  };
  return { ...state, byId: { ...state.byId, [threadId]: thread } };
}

/** The threads its agents started, oldest first. */
export function subthreadsOf(state: ThreadsState, threadId: string): ThreadState[] {
  return state.order
    .flatMap((id) => {
      const thread = state.byId[id];
      return thread?.parent?.id === threadId ? [thread] : [];
    })
    .reverse();
}

export function pendingApproval(thread: ThreadState): Approval | undefined {
  const item = thread.items.find((it) => it.kind === "approval");
  return item?.kind === "approval" ? item.approval : undefined;
}

/** Questions the agent ended its last turn on. */
export function openQuestions(thread: ThreadState): AgentQuestion[] | null {
  if (thread.status !== "idle") return null;
  const lastUser = thread.items.findLastIndex((it) => it.kind === "user");
  const asked = thread.items.findLast(
    (it, i) => i > lastUser && it.kind === "assistant" && it.questions,
  );
  return asked?.kind === "assistant" ? (asked.questions ?? null) : null;
}

export function setChanges(
  state: ThreadsState,
  threadId: string,
  repos: RepoChanges[],
): ThreadsState {
  const thread = state.byId[threadId];
  if (!thread) return state;
  return { ...state, byId: { ...state.byId, [threadId]: { ...thread, changes: repos } } };
}

export function changeCount(thread: ThreadState): number {
  return thread.changes?.reduce((n, r) => n + r.files.length, 0) ?? 0;
}

export function markRead(state: ThreadsState, threadId: string): ThreadsState {
  const thread = state.byId[threadId];
  if (!thread?.unread) return state;
  return { ...state, byId: { ...state.byId, [threadId]: { ...thread, unread: false } } };
}
