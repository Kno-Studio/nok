import { randomUUID } from "node:crypto";
import type {
  AgentEvent,
  Approval,
  ApprovalDecision,
  ThreadPush,
  ThreadStatus,
  UnsequencedPush,
} from "@nok/contracts";
import type {
  ApprovalRequest,
  RunTurn,
  ApprovalDecision as TurnDecision,
} from "../adapters/types.ts";
import type { RepoRef } from "../mcp/types.ts";
import { rpcError } from "../rpc-error.ts";

type ResolvedBy = "user" | "stopped" | "ended";

interface PendingApproval {
  approval: Approval;
  resolve: (decision: TurnDecision) => void;
}

interface Thread {
  id: string;
  /** Unset only for threads from before spaces existed, until a space adopts them. */
  spaceId?: string;
  status: ThreadStatus;
  turnStartedAt: number | null;
  /** The provider's session id, so the next turn continues the same conversation. */
  sessionId?: string;
  /** Memory snapshot taken when the thread started; the same for every turn. */
  systemPrompt?: string;
  controller?: AbortController;
  pending: Map<string, PendingApproval>;
}

export interface ThreadManagerOptions {
  runTurn: RunTurn;
  publish: (msg: UnsequencedPush) => void;
  /** The space's repos, looked up at each turn. Throws when the space is gone. */
  reposFor?: (spaceId: string) => RepoRef[];
  /** Reads Nok's memory when a thread starts (GLOBAL.md for now). */
  readMemory?: () => string | undefined;
  newId?: () => string;
  now?: () => number;
}

export const RESTARTED_MESSAGE = "The daemon restarted during this turn.";

const DENY_MESSAGES: Record<ResolvedBy, string> = {
  user: "The user denied this action.",
  stopped: "The user stopped the turn.",
  ended: "The turn ended before the user answered.",
};

/**
 * Threads, their turns and the approvals turns wait on. In memory for now; SQLite arrives
 * later. Sees only normalised events, never provider-specific ones.
 */
export function createThreadManager({
  runTurn,
  publish,
  readMemory = () => undefined,
  reposFor = () => [],
  newId = () => randomUUID().slice(0, 8),
  now = Date.now,
}: ThreadManagerOptions) {
  const threads = new Map<string, Thread>();

  const setStatus = (thread: Thread, status: ThreadStatus) => {
    thread.status = status;
    publish({
      kind: "thread_status",
      threadId: thread.id,
      status,
      turnStartedAt: thread.turnStartedAt,
    });
  };

  const publishEvent = (thread: Thread, event: AgentEvent) =>
    publish({ kind: "event", threadId: thread.id, event });

  function resolveApproval(
    thread: Thread,
    approvalId: string,
    decision: ApprovalDecision,
    by: ResolvedBy,
  ) {
    const pending = thread.pending.get(approvalId);
    if (!pending) return false;
    thread.pending.delete(approvalId);
    pending.resolve(
      decision === "allow" ? { allow: true } : { allow: false, message: DENY_MESSAGES[by] },
    );
    publish({ kind: "approval_resolved", threadId: thread.id, approvalId, decision, by });
    if (thread.pending.size === 0 && thread.status === "waiting") setStatus(thread, "running");
    return true;
  }

  const denyAll = (thread: Thread, by: ResolvedBy) => {
    for (const id of [...thread.pending.keys()]) resolveApproval(thread, id, "deny", by);
  };

  function requestApproval(thread: Thread, request: ApprovalRequest): Promise<TurnDecision> {
    return new Promise((resolve) => {
      if (!thread.controller || thread.controller.signal.aborted) {
        resolve({ allow: false, message: DENY_MESSAGES.ended });
        return;
      }
      const approval: Approval = {
        id: `ap_${newId()}`,
        toolName: request.toolName,
        input: request.input,
        toolCallId: request.toolCallId,
        requestedAt: now(),
      };
      thread.pending.set(approval.id, { approval, resolve });
      publish({ kind: "approval_requested", threadId: thread.id, approval });
      if (thread.status !== "waiting") setStatus(thread, "waiting");
    });
  }

  async function runInThread(thread: Thread, prompt: string): Promise<void> {
    const controller = new AbortController();
    thread.controller = controller;
    thread.turnStartedAt = now();
    setStatus(thread, "running");
    publishEvent(thread, {
      type: "message",
      messageId: `msg_${newId()}`,
      role: "user",
      text: prompt,
    });

    let reason: "completed" | "interrupted" | "failed" = "failed";
    try {
      const repos = thread.spaceId ? reposFor(thread.spaceId) : [];
      for await (const event of runTurn({
        prompt,
        repos,
        resumeSessionId: thread.sessionId,
        systemPrompt: thread.systemPrompt,
        signal: controller.signal,
        requestApproval: (request) => requestApproval(thread, request),
      })) {
        if (event.type === "session_started") thread.sessionId = event.sessionId;
        if (event.type === "done") reason = event.reason;
        publishEvent(thread, event);
      }
    } catch (err) {
      publishEvent(thread, {
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      });
      publishEvent(thread, { type: "done", reason: "failed" });
    } finally {
      thread.controller = undefined;
      denyAll(thread, "ended");
      thread.turnStartedAt = null;
      setStatus(thread, reason === "failed" ? "failed" : "idle");
    }
  }

  function get(threadId: string): Thread {
    const thread = threads.get(threadId);
    if (!thread) throw rpcError("not_found", `No thread ${threadId}.`);
    return thread;
  }

  /** Rebuilds threads from their pushes; approvals still open come back as ids only. */
  function replay(history: ThreadPush[]) {
    const open = new Map<string, Set<string>>();
    // Restored threads share one fresh snapshot; the old one went with the last run.
    const memory = history.length > 0 ? readMemory() : undefined;
    for (const push of history) {
      let thread = threads.get(push.threadId);
      if (!thread) {
        thread = {
          id: push.threadId,
          status: "idle",
          turnStartedAt: null,
          systemPrompt: memory,
          pending: new Map(),
        };
        threads.set(thread.id, thread);
        open.set(thread.id, new Set());
      }
      const ids = open.get(thread.id) as Set<string>;
      if (push.kind === "thread_space") {
        thread.spaceId = push.spaceId;
      } else if (push.kind === "thread_status") {
        thread.status = push.status;
        thread.turnStartedAt = push.turnStartedAt;
      } else if (push.kind === "event" && push.event.type === "session_started") {
        thread.sessionId = push.event.sessionId;
      } else if (push.kind === "approval_requested") {
        ids.add(push.approval.id);
      } else if (push.kind === "approval_resolved") {
        ids.delete(push.approvalId);
      }
    }
    return open;
  }

  return {
    /**
     * Loads threads saved by an earlier daemon run. A turn can't outlive the daemon, so threads
     * that were mid-turn end as failed, and their open approvals as ended.
     */
    restore(history: ThreadPush[]): void {
      for (const [threadId, approvalIds] of replay(history)) {
        const thread = get(threadId);
        if (thread.status !== "running" && thread.status !== "waiting") continue;
        for (const approvalId of approvalIds) {
          publish({
            kind: "approval_resolved",
            threadId,
            approvalId,
            decision: "deny",
            by: "ended",
          });
        }
        publishEvent(thread, { type: "error", message: RESTARTED_MESSAGE });
        publishEvent(thread, { type: "done", reason: "failed" });
        thread.turnStartedAt = null;
        setStatus(thread, "failed");
      }
    },
    /** Gives threads from before spaces existed to this space. */
    adopt(spaceId: string): void {
      for (const thread of threads.values()) {
        if (thread.spaceId) continue;
        thread.spaceId = spaceId;
        publish({ kind: "thread_space", threadId: thread.id, spaceId });
      }
    },
    start(prompt: string, spaceId: string): string {
      const thread: Thread = {
        id: `th_${newId()}`,
        spaceId,
        status: "idle",
        turnStartedAt: null,
        systemPrompt: readMemory(),
        pending: new Map(),
      };
      threads.set(thread.id, thread);
      publish({ kind: "thread_space", threadId: thread.id, spaceId });
      void runInThread(thread, prompt);
      return thread.id;
    },
    send(threadId: string, prompt: string): void {
      const thread = get(threadId);
      if (thread.controller) {
        throw rpcError("busy", "Claude is still working. Stop it or wait for it to finish.");
      }
      void runInThread(thread, prompt);
    },
    interrupt(threadId: string): void {
      const thread = get(threadId);
      denyAll(thread, "stopped");
      thread.controller?.abort();
    },
    approve(threadId: string, approvalId: string, decision: ApprovalDecision): void {
      if (!resolveApproval(get(threadId), approvalId, decision, "user")) {
        throw rpcError("not_found", "That approval was already answered or has expired.");
      }
    },
  };
}

export type ThreadManager = ReturnType<typeof createThreadManager>;
