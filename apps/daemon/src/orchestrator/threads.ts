import { randomUUID } from "node:crypto";
import type { AgentEvent, ServerMessage, ThreadStatus } from "@nok/contracts";
import type { RunTurn } from "../adapters/types.ts";
import { rpcError } from "../rpc-error.ts";

interface Thread {
  id: string;
  status: ThreadStatus;
  /** The provider's session id, so the next turn continues the same conversation. */
  sessionId?: string;
  controller?: AbortController;
}

export interface ThreadManagerOptions {
  runTurn: RunTurn;
  publish: (msg: ServerMessage) => void;
  newId?: () => string;
}

/**
 * Threads and their turns. In memory for now; SQLite arrives with the worktree milestone.
 * Sees only normalised events, never provider-specific ones.
 */
export function createThreadManager({
  runTurn,
  publish,
  newId = () => `th_${randomUUID().slice(0, 8)}`,
}: ThreadManagerOptions) {
  const threads = new Map<string, Thread>();

  const setStatus = (thread: Thread, status: ThreadStatus, turnStartedAt: number | null) => {
    thread.status = status;
    publish({ kind: "thread_status", threadId: thread.id, status, turnStartedAt });
  };

  const publishEvent = (thread: Thread, event: AgentEvent) =>
    publish({ kind: "event", threadId: thread.id, event });

  async function runInThread(thread: Thread, prompt: string): Promise<void> {
    const controller = new AbortController();
    thread.controller = controller;
    setStatus(thread, "running", Date.now());
    publishEvent(thread, { type: "message", messageId: newId(), role: "user", text: prompt });

    let reason: "completed" | "interrupted" | "failed" = "failed";
    try {
      for await (const event of runTurn({
        prompt,
        resumeSessionId: thread.sessionId,
        signal: controller.signal,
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
      setStatus(thread, reason === "failed" ? "failed" : "idle", null);
    }
  }

  function get(threadId: string): Thread {
    const thread = threads.get(threadId);
    if (!thread) throw rpcError("not_found", `No thread ${threadId}.`);
    return thread;
  }

  return {
    start(prompt: string): string {
      const thread: Thread = { id: newId(), status: "idle" };
      threads.set(thread.id, thread);
      void runInThread(thread, prompt);
      return thread.id;
    },
    send(threadId: string, prompt: string): void {
      const thread = get(threadId);
      if (thread.status === "running") {
        throw rpcError("busy", "Claude is still working. Stop it or wait for it to finish.");
      }
      void runInThread(thread, prompt);
    },
    interrupt(threadId: string): void {
      get(threadId).controller?.abort();
    },
  };
}

export type ThreadManager = ReturnType<typeof createThreadManager>;
