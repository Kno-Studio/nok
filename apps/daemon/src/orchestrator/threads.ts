import { randomUUID } from "node:crypto";
import { join, relative } from "node:path";
import type {
  AgentEvent,
  Approval,
  ApprovalDecision,
  Commit,
  RepoChanges,
  ThreadMode,
  ThreadPush,
  ThreadRepo,
  ThreadStatus,
  UnsequencedPush,
} from "@nok/contracts";
import type {
  ApprovalRequest,
  RunTurn,
  ApprovalDecision as TurnDecision,
} from "../adapters/types.ts";
import { readChanges } from "../git/changes.ts";
import { commitAll, commitPaths, discardChanges } from "../git/commit.ts";
import { currentBranch } from "../git/exec.ts";
import { addWorktree, branchName } from "../git/worktree.ts";
import type { RepoRef } from "../mcp/types.ts";
import { nokHome } from "../paths.ts";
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
  mode: ThreadMode;
  /** The model for the next turn; `default` leaves it to the agent. */
  model: string;
  /** First line of the first prompt; names worktree branches. */
  title: string;
  /** Where the thread works, once its first turn set it up. */
  repos: ThreadRepo[];
  /** Absolute paths the agent's edit tools changed. */
  edited: Set<string>;
  /** Serialises change reads so pushes arrive in order. */
  changesRun: Promise<unknown>;
}

export interface ThreadManagerOptions {
  runTurn: RunTurn;
  publish: (msg: UnsequencedPush) => void;
  /** The space's repos, looked up at each turn. Throws when the space is gone. */
  reposFor?: (spaceId: string) => RepoRef[];
  /** Reads Nok's memory when a thread starts (GLOBAL.md for now). */
  readMemory?: () => string | undefined;
  /** Where worktrees go; ~/.nok/worktrees by default. */
  worktreesDir?: string;
  newId?: () => string;
  now?: () => number;
}

const firstLine = (text: string) => text.split("\n")[0]?.trim().slice(0, 80) ?? "";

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
  worktreesDir = join(nokHome(), "worktrees"),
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

  /** The space's repos as this thread works in them; makes worktrees for repos new to it. */
  async function prepareRepos(thread: Thread, repos: RepoRef[]): Promise<ThreadRepo[]> {
    const next: ThreadRepo[] = [];
    for (const repo of repos) {
      if (thread.mode === "local") {
        next.push({
          name: repo.name,
          repoPath: repo.path,
          path: repo.path,
          branch: await currentBranch(repo.path),
        });
        continue;
      }
      const known = thread.repos.find((r) => r.repoPath === repo.path);
      if (known) {
        next.push({ ...known, name: repo.name });
        continue;
      }
      const dir = join(worktreesDir, thread.id, repo.name);
      const branch = branchName(thread.title, thread.id.replace(/^th_/, "").slice(0, 4));
      await addWorktree(repo.path, dir, branch);
      next.push({ name: repo.name, repoPath: repo.path, path: dir, branch });
    }
    if (JSON.stringify(next) !== JSON.stringify(thread.repos)) {
      thread.repos = next;
      publish({ kind: "thread_workspace", threadId: thread.id, mode: thread.mode, repos: next });
    }
    return next;
  }

  const editedIn = (thread: Thread, repo: ThreadRepo) => (path: string) => {
    if (thread.mode === "worktree") return true;
    for (const abs of thread.edited) {
      const rel = relative(repo.path, abs);
      if (rel === path) return true;
    }
    return false;
  };

  async function readThreadChanges(thread: Thread): Promise<RepoChanges[]> {
    return Promise.all(
      thread.repos.map(async (repo) => ({
        name: repo.name,
        branch: repo.branch,
        files: await readChanges(repo.path, editedIn(thread, repo)).catch(() => []),
      })),
    );
  }

  /** Reads the changes and pushes them; runs one at a time per thread. */
  function refreshChanges(thread: Thread): Promise<unknown> {
    if (thread.repos.length === 0) return thread.changesRun;
    thread.changesRun = thread.changesRun.then(async () => {
      const repos = await readThreadChanges(thread);
      publish({ kind: "thread_changes", threadId: thread.id, repos });
    });
    return thread.changesRun;
  }

  function assertIdle(thread: Thread) {
    if (thread.controller) {
      throw rpcError("busy", "Claude is still working. Stop it or wait for it to finish.");
    }
  }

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
      const space = thread.spaceId ? reposFor(thread.spaceId) : [];
      const repos = await prepareRepos(thread, space);
      for await (const event of runTurn({
        prompt,
        repos: repos.map((r) => ({ name: r.name, path: r.path })),
        resumeSessionId: thread.sessionId,
        model: thread.model,
        systemPrompt: thread.systemPrompt,
        signal: controller.signal,
        requestApproval: (request) => requestApproval(thread, request),
      })) {
        if (event.type === "session_started") thread.sessionId = event.sessionId;
        if (event.type === "done") reason = event.reason;
        publishEvent(thread, event);
        if (event.type === "file_edit") {
          thread.edited.add(event.path);
          void refreshChanges(thread);
        }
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
      await refreshChanges(thread);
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
          mode: "local",
          model: "default",
          title: "",
          repos: [],
          edited: new Set(),
          changesRun: Promise.resolve(),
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
      } else if (push.kind === "thread_model") {
        thread.model = push.model;
      } else if (push.kind === "thread_workspace") {
        thread.mode = push.mode;
        thread.repos = push.repos;
      } else if (push.kind === "event" && push.event.type === "session_started") {
        thread.sessionId = push.event.sessionId;
      } else if (push.kind === "event" && push.event.type === "file_edit") {
        thread.edited.add(push.event.path);
      } else if (push.kind === "event" && push.event.type === "message" && !thread.title) {
        thread.title = firstLine(push.event.text);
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
    start(prompt: string, spaceId: string, mode: ThreadMode = "local", model = "default"): string {
      const thread: Thread = {
        id: `th_${newId()}`,
        spaceId,
        status: "idle",
        turnStartedAt: null,
        systemPrompt: readMemory(),
        pending: new Map(),
        mode,
        model,
        title: firstLine(prompt),
        repos: [],
        edited: new Set(),
        changesRun: Promise.resolve(),
      };
      threads.set(thread.id, thread);
      publish({ kind: "thread_space", threadId: thread.id, spaceId });
      publish({ kind: "thread_workspace", threadId: thread.id, mode, repos: [] });
      publish({ kind: "thread_model", threadId: thread.id, model });
      void runInThread(thread, prompt);
      return thread.id;
    },
    /** Switches the model; a running turn keeps its own, the next turn uses this one. */
    setModel(threadId: string, model: string): void {
      const thread = get(threadId);
      if (thread.model === model) return;
      thread.model = model;
      publish({ kind: "thread_model", threadId, model });
    },
    send(threadId: string, prompt: string): void {
      const thread = get(threadId);
      assertIdle(thread);
      void runInThread(thread, prompt);
    },
    async changes(threadId: string): Promise<RepoChanges[]> {
      return readThreadChanges(get(threadId));
    },
    /** Local mode commits only files the thread edited; worktree mode commits everything. */
    async commit(threadId: string, message: string): Promise<Commit[]> {
      const thread = get(threadId);
      assertIdle(thread);
      const commits: Commit[] = [];
      for (const repo of await readThreadChanges(thread)) {
        const where = thread.repos.find((r) => r.name === repo.name);
        const files = repo.files.filter((f) => f.byThread);
        if (!where || files.length === 0) continue;
        const sha =
          thread.mode === "worktree"
            ? await commitAll(where.path, message)
            : await commitPaths(
                where.path,
                message,
                files.map((f) => f.path),
              );
        commits.push({ repo: repo.name, sha });
      }
      if (commits.length === 0) {
        throw rpcError(
          "bad_request",
          thread.mode === "local"
            ? "This thread hasn’t changed any files, so there’s nothing to commit."
            : "There’s nothing to commit.",
        );
      }
      publish({ kind: "thread_committed", threadId, commits });
      await refreshChanges(thread);
      return commits;
    },
    async discard(threadId: string): Promise<void> {
      const thread = get(threadId);
      assertIdle(thread);
      if (thread.mode !== "worktree") {
        throw rpcError("bad_request", "Only worktree threads can discard changes.");
      }
      for (const repo of thread.repos) await discardChanges(repo.path);
      await refreshChanges(thread);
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
