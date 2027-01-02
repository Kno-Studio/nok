import { randomUUID } from "node:crypto";
import { join, relative } from "node:path";
import {
  type AccessMode,
  type AgentEvent,
  type AgentId,
  type Approval,
  type ApprovalDecision,
  accessOf,
  agentName,
  type Commit,
  DEFAULT_AGENT,
  type Effort,
  type GitIdentity,
  type QuestionAnswers,
  type RememberScope,
  type RepoChanges,
  type Resume,
  type ThreadAccess,
  type ThreadMode,
  type ThreadPush,
  type ThreadRepo,
  type ThreadStatus,
  turnMode,
  type UnsequencedPush,
} from "@nok/contracts";
import type {
  ApprovalRequest,
  Continuation,
  JobHandle,
  RunTurn,
  Subagent,
  SubagentHandle,
  ApprovalDecision as TurnDecision,
} from "../adapters/types.ts";
import { createAttachments } from "../files/attachments.ts";
import { readChanges } from "../git/changes.ts";
import { commitAll, commitPaths, discardChanges } from "../git/commit.ts";
import { currentBranch } from "../git/exec.ts";
import { addWorktree, branchName } from "../git/worktree.ts";
import type { RepoRef } from "../mcp/types.ts";
import { nokHome } from "../paths.ts";
import { answersText } from "../permissions/questions.ts";
import {
  allowedInSession,
  noAllows,
  rememberForSession,
  rememberScopes,
  type SessionAllows,
} from "../permissions/session.ts";
import type { OpenJob } from "../pty/terminals.ts";
import { rpcError } from "../rpc-error.ts";
import type { RegisterTools, ToolScope } from "../tools/scope.ts";
import { briefFor } from "./brief.ts";
import { type CommandEdits, createCommandEdits } from "./command-edits.ts";
import { buildHandoff, remember, withHandoff } from "./handoff.ts";
import type { ThreadHistory } from "./history.ts";
import {
  gitEnv,
  PLAN_APPROVED,
  preAnswer,
  type RuleStore,
  rememberCommand,
} from "./permissions.ts";
import {
  findPoint,
  markPoint,
  moveTo,
  type Rewindable,
  resumeFrom,
  rewind,
  turnDone,
} from "./rewind.ts";
import { runSubthread } from "./subthreads.ts";

type ResolvedBy = "user" | "stopped" | "ended";

interface PendingApproval {
  approval: Approval;
  request: ApprovalRequest;
  resolve: (decision: TurnDecision) => void;
}

/** The user's answer to an approval. */
export interface ApprovalAnswer {
  decision: ApprovalDecision;
  remember?: RememberScope | null;
  reason?: string;
  answers?: QuestionAnswers;
}

interface Thread extends Rewindable, ThreadAccess {
  id: string;
  /** The thread whose agent started this one. Always a main thread, however deep it started. */
  parentId?: string;
  /** The message in the main thread whose turn started it. */
  startedBy?: string;
  /** Stops a sub-thread's agent; missing when only stopping its parent does. */
  stop?: () => void;
  spaceId?: string;
  status: ThreadStatus;
  turnStartedAt: number | null;
  /** How long its last turn took. */
  workedMs?: number;
  systemPrompt?: string;
  controller?: AbortController;
  /** Only for local threads: every change in a worktree is the thread's. */
  commandEdits?: CommandEdits;
  pending: Map<string, PendingApproval>;
  /** What Nok's own tools asked for once and got. Gone after a restart. */
  granted?: Set<string>;
  mode: ThreadMode;
  allows: SessionAllows;
  model: string;
  effort?: Effort;
  /** Chosen while `agent` was working: it takes over once that turn ends. */
  nextAgent?: AgentId;
  /** What the running turn was sent with; `model` may already be the next agent's. */
  turnModel?: string;
  title: string;
  repos: ThreadRepo[];
  edited: Set<string>;
  /** Serialises change reads so pushes arrive in order. */
  changesRun: Promise<unknown>;
  /** Every session it has used, so none is offered as one to pick up. */
  sessions: Set<string>;
  /** What the user ran in a terminal while the agent was busy, to tell it next. */
  reports: string[];
  schedule?: { at: number; prompt: string; timer: ReturnType<typeof setTimeout> };
}

export interface ThreadManagerOptions {
  /** Runs turns for any agent without its own entry in `adapters`. */
  runTurn?: RunTurn;
  adapters?: Partial<Record<AgentId, RunTurn>>;
  publish: (msg: UnsequencedPush) => void;
  reposFor?: (spaceId: string) => RepoRef[];
  /** GLOBAL.md plus the memory of the space's profile. */
  readMemory?: (spaceId?: string) => string | undefined;
  gitIdentity?: (spaceId: string) => GitIdentity | null;
  /** Whether agents look at their changes in the browser. */
  checksChanges?: (spaceId: string) => boolean;
  /** Full access is only for spaces whose repos are all trusted. */
  canFullAccess?: (spaceId: string) => boolean;
  rules?: RuleStore;
  /** Shows a command an agent left running in the background. */
  startJob?: (job: OpenJob) => JobHandle;
  /** Closes a deleted thread's terminals and stops what its agent left running. */
  closeTerminals?: (threadId: string) => void;
  /** The tools an agent gets for its thread's terminals and browser. */
  toolsFor?: (scope: ToolScope) => RegisterTools;
  worktreesDir?: string;
  /** Where an image sent with a message lives; defaults to ~/.nok/attachments. */
  locateImage?: (id: string) => { path: string; mime: string };
  newId?: () => string;
  now?: () => number;
}

const isWorking = (status: ThreadStatus) => status === "running" || status === "waiting";

const firstLine = (text: string) => text.split("\n")[0]?.trim().slice(0, 80) ?? "";

export const RESTARTED_MESSAGE = "The daemon restarted during this turn.";

const DENY_MESSAGES: Record<ResolvedBy, string> = {
  user: "The user denied this action.",
  stopped: "The user stopped the turn.",
  ended: "The turn ended before the user answered.",
};
const SKIPPED_MESSAGE = "The user skipped these questions. Go on with your best judgement.";

const denial = (message: string, reason?: string): TurnDecision =>
  reason
    ? { allow: false, message: `${message} They said:\n${reason}`, reason }
    : { allow: false, message };

export function createThreadManager({
  runTurn,
  adapters = {},
  publish,
  readMemory = () => undefined,
  gitIdentity = () => null,
  checksChanges = () => false,
  canFullAccess = () => false,
  rules,
  startJob,
  closeTerminals,
  toolsFor,
  reposFor = () => [],
  worktreesDir = join(nokHome(), "worktrees"),
  locateImage = createAttachments().locate,
  newId = () => randomUUID().slice(0, 8),
  now = Date.now,
}: ThreadManagerOptions) {
  /** Threads used since the start. `find` reads the others from `history` when they're needed. */
  const threads = new Map<string, Thread>();
  let history: ThreadHistory | undefined;

  const setStatus = (thread: Thread, status: ThreadStatus, workedMs?: number) => {
    thread.status = status;
    publish({
      kind: "thread_status",
      threadId: thread.id,
      status,
      turnStartedAt: thread.turnStartedAt,
      at: now(),
      ...(workedMs !== undefined && { workedMs }),
    });
  };

  const publishEvent = (thread: Thread, event: AgentEvent) =>
    publish({ kind: "event", threadId: thread.id, event });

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

  function refreshChanges(thread: Thread): Promise<unknown> {
    if (thread.repos.length === 0) return thread.changesRun;
    thread.changesRun = thread.changesRun.then(async () => {
      const repos = await readThreadChanges(thread);
      publish({ kind: "thread_changes", threadId: thread.id, repos });
    });
    return thread.changesRun;
  }

  const rootId = (thread: Thread) => thread.parentId ?? thread.id;
  const childrenOf = (thread: Thread) =>
    [...threads.values()].filter((t) => t.parentId === thread.id);

  /** A sub-thread's edits are its parent's too, so the parent can show and commit them. */
  async function recordEdit(thread: Thread, path: string) {
    const parent = thread.parentId ? threads.get(thread.parentId) : undefined;
    for (const t of parent ? [thread, parent] : [thread]) {
      t.edited.add(path);
      void refreshChanges(t);
    }
    // Or a command running in one would be credited with what another changed.
    for (const t of threads.values()) {
      if (t !== thread && rootId(t) === rootId(thread)) await t.commandEdits?.edited(path);
    }
  }

  /** Another thread working in the same checkout may have made the change. */
  const beingEditedElsewhere = (thread: Thread, path: string) =>
    [...threads.values()].some(
      (t) => rootId(t) !== rootId(thread) && t.controller && t.edited.has(path),
    );

  function assertMain(thread: Thread) {
    if (thread.parentId) {
      throw rpcError("bad_request", "An agent runs this thread. Write in its main thread instead.");
    }
  }

  function assertIdle(thread: Thread) {
    if (thread.controller) {
      throw rpcError(
        "busy",
        `${agentName(thread.agent)} is still working. Stop it or wait for it to finish.`,
      );
    }
  }

  function resolveApproval(
    thread: Thread,
    approvalId: string,
    { decision, reason, answers }: ApprovalAnswer,
    by: ResolvedBy,
  ) {
    const pending = thread.pending.get(approvalId);
    if (!pending) return false;
    thread.pending.delete(approvalId);
    const { questions } = pending.approval;
    pending.resolve(
      decision === "allow"
        ? { allow: true, ...(answers && { answers }) }
        : denial(by === "user" && questions ? SKIPPED_MESSAGE : DENY_MESSAGES[by], reason),
    );
    const reply = reason || (questions && answers ? answersText(questions, answers) : "");
    publish({
      kind: "approval_resolved",
      threadId: thread.id,
      approvalId,
      decision,
      by,
      ...(reply && { reply }),
    });
    if (thread.pending.size === 0 && thread.status === "waiting") setStatus(thread, "running");
    return true;
  }

  const denyAll = (thread: Thread, by: ResolvedBy) => {
    for (const id of [...thread.pending.keys()])
      resolveApproval(thread, id, { decision: "deny" }, by);
  };

  const turnEnded = (thread: Thread) => !thread.controller || thread.controller.signal.aborted;

  async function requestApproval(thread: Thread, request: ApprovalRequest): Promise<TurnDecision> {
    if (turnEnded(thread)) return { allow: false, message: DENY_MESSAGES.ended };
    const answer = await preAnswer({
      permission: turnMode(thread),
      request,
      repos: thread.repos,
      rules,
      allows: thread.allows,
    }).catch(() => null);
    // What's remembered doesn't count while planning, so nothing is offered then.
    const remember = thread.planning ? [] : await rememberScopes(request, thread.repos);
    const decision = answer ?? (await askUser(thread, request, remember));
    if (decision.allow) await thread.commandEdits?.allowed(request.toolCallId);
    return decision;
  }

  /** One yes for the session can answer other requests already waiting. */
  async function answerCovered(thread: Thread) {
    for (const [id, { request }] of [...thread.pending]) {
      if (await allowedInSession(thread.allows, request, thread.repos)) {
        resolveApproval(thread, id, { decision: "allow" }, "user");
      }
    }
  }

  function askUser(
    thread: Thread,
    request: ApprovalRequest,
    remember: RememberScope[] = [],
  ): Promise<TurnDecision> {
    return new Promise((resolve) => {
      if (turnEnded(thread)) {
        resolve({ allow: false, message: DENY_MESSAGES.ended });
        return;
      }
      const approval: Approval = {
        id: `ap_${newId()}`,
        toolName: request.toolName,
        input: request.input,
        toolCallId: request.toolCallId,
        requestedAt: now(),
        remember,
        ...(request.questions && { questions: request.questions }),
      };
      thread.pending.set(approval.id, { approval, request, resolve });
      publish({ kind: "approval_requested", threadId: thread.id, approval });
      if (thread.status !== "waiting") setStatus(thread, "waiting");
    });
  }

  function toolScope(thread: Thread, roots: string[]): ToolScope {
    thread.granted ??= new Set();
    return {
      threadId: thread.id,
      spaceId: thread.spaceId ?? "",
      cwd: roots[0] ?? "",
      roots,
      permission: () => turnMode(thread),
      ask: (request) => askUser(thread, request),
      granted: thread.granted,
    };
  }

  function beginTurn(thread: Thread, prompt: string, images: string[] = []) {
    setStatus(thread, "running");
    const messageId = `msg_${newId()}`;
    markPoint(thread, messageId);
    publishEvent(thread, {
      type: "message",
      messageId,
      role: "user",
      text: prompt,
      ...(images.length > 0 && { images }),
    });
    thread.messages = remember(thread.messages, {
      role: "user",
      agent: thread.agent,
      text: prompt,
    });
  }

  async function endTurn(thread: Thread, status: ThreadStatus) {
    const workedMs = Math.max(0, now() - (thread.turnStartedAt ?? now()));
    thread.workedMs = workedMs;
    thread.controller = undefined;
    handOver(thread);
    thread.commandEdits = undefined;
    denyAll(thread, "ended");
    thread.turnStartedAt = null;
    await refreshChanges(thread);
    setStatus(thread, status, workedMs);
  }

  async function applyEvent(thread: Thread, event: AgentEvent) {
    if (event.type === "message" && event.role === "assistant") {
      const { text } = event;
      thread.messages = remember(thread.messages, { role: "assistant", agent: thread.agent, text });
    }
    if (event.type === "plan") thread.plan = event.steps;
    if (event.type === "done") turnDone(thread, event.checkpoint);
    publishEvent(thread, event);
    if (event.type === "file_edit") {
      await recordEdit(thread, event.path);
      await thread.commandEdits?.edited(event.path);
    }
    if (event.type === "tool_call") {
      thread.commandEdits?.toolStarted(event.toolCallId, event.name);
    }
    if (event.type === "tool_result") {
      const { toolCallId } = event;
      const changed = (await thread.commandEdits?.toolFinished(toolCallId)) ?? [];
      for (const { path, counts } of changed) {
        if (beingEditedElsewhere(thread, path)) continue;
        publishEvent(thread, { type: "file_edit", toolCallId, path, counts });
        await recordEdit(thread, path);
      }
    }
  }

  /** Gives an agent started inside `starter` a thread of its own, under the main thread. */
  function startSubthread(starter: Thread, subagent: Subagent): SubagentHandle {
    const parent = threads.get(rootId(starter)) ?? starter;
    const { spaceId, agent, mode, permission, planning, allows, repos } = parent;
    const model = subagent.model ?? parent.turnModel ?? parent.model;
    const thread: Thread = {
      id: `th_${newId()}`,
      parentId: parent.id,
      startedBy: parent.points.at(-1)?.messageId,
      stop: subagent.stop,
      spaceId,
      status: "idle",
      turnStartedAt: null,
      pending: new Map(),
      mode,
      permission,
      planning,
      allows,
      model,
      title: subagent.title,
      repos,
      edited: new Set(),
      changesRun: Promise.resolve(),
      reports: [],
      agent,
      messages: [],
      points: [],
      sessions: new Set(),
      plan: null,
    };
    threads.set(thread.id, thread);
    const threadId = thread.id;
    const canStop = subagent.stop !== undefined;
    const { toolCallId } = subagent;
    publish({ kind: "thread_parent", threadId, parentId: parent.id, toolCallId, canStop });
    if (spaceId) publish({ kind: "thread_space", threadId, spaceId });
    publish({ kind: "thread_workspace", threadId, mode, repos });
    publish({ kind: "thread_agent", threadId, agent, from: null });
    publish({ kind: "thread_model", threadId, model });
    publishAccess(thread);

    return runSubthread(subagent.prompt, {
      async begin(prompt) {
        const controller = new AbortController();
        controller.signal.addEventListener("abort", () => thread.stop?.(), { once: true });
        thread.controller = controller;
        thread.turnStartedAt = now();
        beginTurn(thread, prompt);
        // After the prompt, which would otherwise name the thread.
        publish({ kind: "thread_renamed", threadId, title: thread.title });
        await watchCommands(thread);
      },
      event: (event) => applyEvent(thread, event),
      end: (reason) => endTurn(thread, reason === "failed" ? "failed" : "idle"),
      requestApproval: (request) => requestApproval(thread, request),
    });
  }

  async function runInThread(thread: Thread, prompt: string, images: string[] = []): Promise<void> {
    const controller = new AbortController();
    thread.controller = controller;
    thread.turnStartedAt = now();
    // Trust can be taken back after a thread was given full access.
    if (thread.permission === "full_access" && !canFullAccess(thread.spaceId ?? "")) {
      thread.permission = "supervised";
      publishAccess(thread);
    }
    const { agent, model, effort } = thread;
    thread.turnModel = model;
    beginTurn(thread, prompt, images);

    await takeTurn(thread, async () => {
      const space = thread.spaceId ? reposFor(thread.spaceId) : [];
      const repos = sessionRepoFirst(await prepareRepos(thread, space), thread.resumeCwd);
      const run = runnerFor(agent);
      await watchCommands(thread);
      return run({
        prompt: handoffPrompt(thread, prompt),
        images: images.map(locateImage),
        repos: repos.map((r) => ({ name: r.name, path: r.path })),
        resumeSessionId: thread.sessionId,
        branchAt: thread.branching ? thread.checkpoint : undefined,
        model,
        effort,
        systemPrompt: [
          briefFor({
            repos,
            worktree: thread.mode === "worktree",
            tools: toolsFor !== undefined,
            check: !!thread.spaceId && checksChanges(thread.spaceId),
          }),
          // After the brief, so the user's own rules have the last word.
          thread.systemPrompt,
        ]
          .filter(Boolean)
          .join("\n\n"),
        permission: turnMode(thread),
        env: thread.spaceId ? gitEnv(gitIdentity(thread.spaceId)) : {},
        signal: controller.signal,
        requestApproval: (request) => requestApproval(thread, request),
        registerTools: toolsFor?.(
          toolScope(
            thread,
            repos.map((r) => r.path),
          ),
        ),
        startJob:
          startJob &&
          ((job) =>
            startJob({
              ...job,
              agent,
              threadId: thread.id,
              spaceId: thread.spaceId ?? "",
            })),
        startSubagent: (subagent) => startSubthread(thread, subagent),
        onContinue: (turn) => continueThread(thread, turn),
      });
    });
  }

  /** A thread that hit its limit keeps reports until it goes on. */
  function deliver(thread: Thread) {
    if (threads.get(thread.id) !== thread || thread.controller || thread.status === "paused")
      return;
    const report = thread.reports.shift();
    if (report !== undefined) void runInThread(thread, report);
  }

  /** The agent goes on by itself, unless the thread has since moved on. */
  function continueThread(thread: Thread, turn: Continuation): boolean {
    const isCurrent = thread.sessionId === turn.sessionId && !thread.branching;
    if (threads.get(thread.id) !== thread || thread.controller || !isCurrent) return false;
    const controller = new AbortController();
    controller.signal.addEventListener("abort", turn.interrupt, { once: true });
    thread.controller = controller;
    // It adds to the turn that left the job running, and so does its time.
    thread.turnStartedAt = now() - (thread.workedMs ?? 0);
    setStatus(thread, "running");
    void takeTurn(thread, async () => {
      await watchCommands(thread);
      return turn.events;
    });
    return true;
  }

  async function watchCommands(thread: Thread) {
    thread.commandEdits = createCommandEdits(thread.repos.map((r) => r.path));
    await thread.commandEdits.begin();
  }

  /** Follows a turn to its end. */
  async function takeTurn(thread: Thread, open: () => Promise<AsyncIterable<AgentEvent>>) {
    let reason: "completed" | "interrupted" | "failed" = "failed";
    let limited = false;
    try {
      for await (const event of await open()) {
        if (event.type === "session_started") sessionStarted(thread, event.sessionId);
        if (event.type === "done") reason = event.reason;
        if (event.type === "rate_limit") limited = event.status === "limited";
        // The limit notice already says why the turn stopped.
        if (limited && !thread.nextAgent && event.type === "error") continue;
        await applyEvent(thread, event);
      }
    } catch (err) {
      publishEvent(thread, {
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      });
      turnDone(thread);
      publishEvent(thread, { type: "done", reason: "failed" });
    } finally {
      // The limit isn't the next agent's, so there's nothing for it to wait for.
      const paused = limited && reason !== "interrupted" && !thread.nextAgent;
      await endTurn(thread, paused ? "paused" : reason === "failed" ? "failed" : "idle");
      // Stopped means stopped: what is left waits for the next turn.
      if (reason !== "interrupted") deliver(thread);
    }
  }

  /** The first turn after a switch carries the handoff; the transcript shows only the prompt. */
  function handoffPrompt(thread: Thread, prompt: string): string {
    if (!thread.handoffFrom) return prompt;
    // Without this turn's own message: it follows the handoff.
    const messages = thread.messages.slice(0, -1);
    return withHandoff(
      buildHandoff({
        from: thread.handoffFrom,
        to: thread.agent,
        messages,
        plan: thread.plan,
        files: [...thread.edited],
        repos: thread.repos.map((r) => ({ name: r.name, path: r.path })),
      }),
      prompt,
    );
  }

  /**
   * The old session is parked, and a new one starts on the next turn. Switching back before
   * that turn picks the parked session up again, with no handoff.
   */
  function switchAgent(thread: Thread, agent: AgentId, from: AgentId) {
    if (thread.parked?.agent === agent) {
      moveTo(thread, { ...thread.parked, messages: thread.messages, plan: thread.plan });
      return;
    }
    const { sessionId, resumeCwd, checkpoint, branching, handoffFrom, messages, plan } = thread;
    const parked = thread.parked ?? {
      agent: from,
      sessionId,
      resumeCwd,
      checkpoint,
      branching,
      handoffFrom,
    };
    const seeded = messages.length > 0 ? (parked.handoffFrom ?? parked.agent) : undefined;
    moveTo(thread, { agent, messages, plan, handoffFrom: seeded });
    thread.parked = parked;
  }

  /** Call once a turn is over: an agent chosen while it ran takes over from here. */
  function handOver(thread: Thread) {
    const next = thread.nextAgent;
    thread.nextAgent = undefined;
    if (next) switchAgent(thread, next, thread.agent);
  }

  const chosenAgent = (thread: Thread) => thread.nextAgent ?? thread.agent;

  /** The running turn, if any, keeps its agent and session to the end. */
  function chooseAgent(thread: Thread, agent: AgentId, working: boolean) {
    if (working) thread.nextAgent = agent === thread.agent ? undefined : agent;
    else if (agent !== thread.agent) switchAgent(thread, agent, thread.agent);
  }

  function sessionStarted(thread: Thread, sessionId: string) {
    thread.sessionId = sessionId;
    thread.sessions.add(sessionId);
    thread.checkpoint = undefined;
    thread.branching = undefined;
    thread.handoffFrom = undefined;
    thread.parked = undefined;
  }

  function clearSchedule(thread: Thread) {
    if (!thread.schedule) return false;
    clearTimeout(thread.schedule.timer);
    thread.schedule = undefined;
    publish({ kind: "thread_scheduled", threadId: thread.id, at: null, prompt: null });
    return true;
  }

  function arm(thread: Thread, at: number, prompt: string) {
    // setTimeout caps at ~24.8 days; a reset is never that far off.
    const delay = Math.min(Math.max(0, at - now()), 2 ** 31 - 1);
    const timer = setTimeout(() => {
      clearSchedule(thread);
      if (!thread.controller && threads.has(thread.id)) void runInThread(thread, prompt);
    }, delay);
    thread.schedule = { at, prompt, timer };
  }

  function sessionRepoFirst<R extends { path: string }>(repos: R[], cwd?: string): R[] {
    const i = cwd ? repos.findIndex((r) => cwd === r.path || cwd.startsWith(`${r.path}/`)) : -1;
    return i > 0 ? [repos[i] as R, ...repos.slice(0, i), ...repos.slice(i + 1)] : repos;
  }

  function publishAccess({ id, permission, planning }: Thread) {
    publish({ kind: "thread_permission", threadId: id, mode: permission, planning });
  }

  function checkPermission(spaceId: string, mode: AccessMode) {
    if (mode === "full_access" && !canFullAccess(spaceId)) {
      throw rpcError(
        "bad_request",
        "Full access needs every repo in this space marked as trusted. Trust them in Settings.",
      );
    }
  }

  function runnerFor(agent: AgentId): RunTurn {
    const run = adapters[agent] ?? runTurn;
    if (!run) throw rpcError("bad_request", `${agentName(agent)} isn't available here.`);
    return run;
  }

  /** Loads a thread with its sub-threads, and says which approvals were still open. */
  function load(threadId: string): Map<string, Set<string>> {
    const family = new Map<string, Thread>();
    const open = replay(history?.family(threadId) ?? [], family);
    const found = family.get(threadId);
    for (const thread of family.values()) {
      // The others are only there because this one is a fork of them.
      if (found && rootId(thread) === rootId(found)) threads.set(thread.id, thread);
      else open.delete(thread.id);
    }
    return open;
  }

  function find(threadId: string): Thread | undefined {
    if (!threads.has(threadId)) load(threadId);
    return threads.get(threadId);
  }

  function get(threadId: string): Thread {
    const thread = find(threadId);
    if (!thread) throw rpcError("not_found", `No thread ${threadId}.`);
    return thread;
  }

  /** A copy of `from` as it was before the message. It works in the same folders. */
  function copyThread(from: Thread, id: string, messageId: string, title: string): Thread {
    const point = findPoint(from, messageId);
    return {
      ...resumeFrom(point, chosenAgent(from)),
      id,
      spaceId: from.spaceId,
      status: "idle",
      turnStartedAt: null,
      systemPrompt: from.systemPrompt,
      pending: new Map(),
      mode: from.mode,
      permission: from.permission,
      planning: from.planning,
      allows: noAllows(),
      model: from.model,
      effort: from.effort,
      title,
      repos: from.repos,
      edited: new Set(from.edited),
      changesRun: Promise.resolve(),
      reports: [],
      points: from.points.slice(0, from.points.indexOf(point)),
      sessions: new Set(),
    };
  }

  /** Rebuilds threads from their pushes into `threads`. */
  function replay(pushes: ThreadPush[], threads: Map<string, Thread>) {
    const open = new Map<string, Set<string>>();
    for (const push of pushes) {
      if (push.kind === "thread_forked") {
        const from = threads.get(push.fromId);
        if (!from) continue;
        threads.set(push.threadId, copyThread(from, push.threadId, push.messageId, push.title));
        open.set(push.threadId, new Set());
        continue;
      }
      let thread = threads.get(push.threadId);
      if (!thread) {
        thread = {
          id: push.threadId,
          status: "idle",
          turnStartedAt: null,
          pending: new Map(),
          mode: "local",
          permission: "supervised",
          planning: false,
          allows: noAllows(),
          model: "default",
          title: "",
          repos: [],
          edited: new Set(),
          changesRun: Promise.resolve(),
          reports: [],
          agent: DEFAULT_AGENT,
          messages: [],
          points: [],
          sessions: new Set(),
          plan: null,
        };
        threads.set(thread.id, thread);
        open.set(thread.id, new Set());
      }
      const ids = open.get(thread.id) as Set<string>;
      if (push.kind === "thread_parent") {
        thread.parentId = push.parentId;
        thread.startedBy = threads.get(push.parentId)?.points.at(-1)?.messageId;
      } else if (push.kind === "thread_rewound") {
        rewind(thread, push.messageId);
      } else if (push.kind === "thread_space") {
        thread.spaceId = push.spaceId;
      } else if (push.kind === "thread_status") {
        thread.status = push.status;
        thread.turnStartedAt = push.turnStartedAt;
        if (!isWorking(push.status)) handOver(thread);
      } else if (push.kind === "thread_resumed") {
        thread.sessionId ??= push.sessionId;
        thread.resumeCwd = push.cwd;
        thread.title = push.title;
      } else if (push.kind === "thread_renamed") {
        thread.title = push.title;
      } else if (push.kind === "thread_scheduled") {
        thread.schedule =
          push.at && push.prompt
            ? { at: push.at, prompt: push.prompt, timer: undefined as never }
            : undefined;
      } else if (push.kind === "thread_deleted") {
        threads.delete(thread.id);
        open.delete(thread.id);
      } else if (push.kind === "thread_model") {
        thread.model = push.model;
      } else if (push.kind === "thread_effort") {
        thread.effort = push.effort ?? undefined;
      } else if (push.kind === "thread_permission") {
        Object.assign(thread, accessOf(push));
      } else if (push.kind === "thread_agent") {
        if (push.from === null) thread.agent = push.agent;
        else chooseAgent(thread, push.agent, isWorking(thread.status));
      } else if (push.kind === "thread_workspace") {
        thread.mode = push.mode;
        thread.repos = push.repos;
      } else if (push.kind === "event" && push.event.type === "session_started") {
        sessionStarted(thread, push.event.sessionId);
      } else if (push.kind === "event" && push.event.type === "plan") {
        thread.plan = push.event.steps;
      } else if (push.kind === "event" && push.event.type === "done") {
        turnDone(thread, push.event.checkpoint);
      } else if (push.kind === "event" && push.event.type === "file_edit") {
        thread.edited.add(push.event.path);
        if (thread.parentId) threads.get(thread.parentId)?.edited.add(push.event.path);
      } else if (push.kind === "event" && push.event.type === "message") {
        const { role, text, messageId } = push.event;
        if (role === "user") {
          // A turn can begin before the last one's status was saved.
          handOver(thread);
          markPoint(thread, messageId);
        }
        if (!thread.title) thread.title = firstLine(text);
        thread.messages = remember(thread.messages, { role, agent: thread.agent, text });
      } else if (push.kind === "approval_requested") {
        ids.add(push.approval.id);
      } else if (push.kind === "approval_resolved") {
        ids.delete(push.approvalId);
      }
    }
    // A fresh memory snapshot: the old one went with the last run.
    const memory = new Map<string | undefined, string | undefined>();
    for (const threadId of open.keys()) {
      const thread = threads.get(threadId);
      if (!thread) continue;
      if (!memory.has(thread.spaceId)) memory.set(thread.spaceId, readMemory(thread.spaceId));
      thread.systemPrompt = memory.get(thread.spaceId);
    }
    return open;
  }

  return {
    /**
     * Picks up from an earlier daemon run. Only threads with something to do are loaded now:
     * scheduled messages are set again, and as a turn can't outlive the daemon, threads that were
     * mid-turn end as failed, and their open approvals as ended.
     */
    restore(from: ThreadHistory): void {
      history = from;
      const open = new Map<string, Set<string>>();
      for (const { id, status, scheduled } of from.threads()) {
        if (threads.has(id) || (!scheduled && !isWorking(status))) continue;
        for (const [threadId, approvals] of load(id)) open.set(threadId, approvals);
      }
      for (const thread of threads.values()) {
        if (thread.schedule) arm(thread, thread.schedule.at, thread.schedule.prompt);
      }
      for (const [threadId, approvalIds] of open) {
        const thread = get(threadId);
        if (!isWorking(thread.status)) continue;
        for (const approvalId of approvalIds) {
          publish({
            kind: "approval_resolved",
            threadId,
            approvalId,
            decision: "deny",
            by: "ended",
          });
        }
        turnDone(thread);
        handOver(thread);
        publishEvent(thread, { type: "error", message: RESTARTED_MESSAGE });
        publishEvent(thread, { type: "done", reason: "failed" });
        thread.turnStartedAt = null;
        setStatus(thread, "failed");
      }
    },
    /** Where the thread works: its space and repos (worktree paths when it has them). */
    workspace(threadId: string): {
      spaceId: string | null;
      repos: { name: string; path: string }[];
    } {
      const thread = get(threadId);
      return {
        spaceId: thread.spaceId ?? null,
        repos: thread.repos.map((r) => ({ name: r.name, path: r.path })),
      };
    },
    adopt(spaceId: string): void {
      for (const { id, spaceId: known } of history?.threads() ?? []) if (!known) find(id);
      for (const thread of threads.values()) {
        if (thread.spaceId) continue;
        thread.spaceId = spaceId;
        publish({ kind: "thread_space", threadId: thread.id, spaceId });
      }
    },
    start(
      prompt: string,
      spaceId: string,
      mode: ThreadMode = "local",
      model = "default",
      resume?: Resume,
      agent: AgentId = DEFAULT_AGENT,
      permission: AccessMode = "supervised",
      images: string[] = [],
      effort: Effort | null = null,
      planning = false,
    ): string {
      checkPermission(spaceId, permission);
      runnerFor(resume?.agent ?? agent);
      const thread: Thread = {
        id: `th_${newId()}`,
        spaceId,
        status: "idle",
        turnStartedAt: null,
        systemPrompt: readMemory(spaceId),
        pending: new Map(),
        permission,
        planning,
        allows: noAllows(),
        // A resumed session continues in the folder it ran in, so it can't move to a worktree.
        mode: resume ? "local" : mode,
        model,
        effort: effort ?? undefined,
        title: resume?.title ?? (firstLine(prompt) || "Image"),
        sessionId: resume?.sessionId,
        resumeCwd: resume?.cwd,
        repos: [],
        edited: new Set(),
        changesRun: Promise.resolve(),
        reports: [],
        // Only the agent that wrote a session can resume it.
        agent: resume?.agent ?? agent,
        messages: [],
        points: [],
        sessions: new Set(),
        plan: null,
      };
      threads.set(thread.id, thread);
      publish({ kind: "thread_space", threadId: thread.id, spaceId });
      if (resume) publish({ kind: "thread_resumed", threadId: thread.id, ...resume });
      publish({ kind: "thread_workspace", threadId: thread.id, mode: thread.mode, repos: [] });
      publish({ kind: "thread_agent", threadId: thread.id, agent: thread.agent, from: null });
      publish({ kind: "thread_model", threadId: thread.id, model });
      if (effort) publish({ kind: "thread_effort", threadId: thread.id, effort });
      publishAccess(thread);
      void runInThread(thread, prompt, images);
      return thread.id;
    },
    hasSession: (sessionId: string): boolean =>
      history?.hasSession(sessionId) ||
      [...threads.values()].some(
        (t) =>
          t.sessionId === sessionId ||
          t.parked?.sessionId === sessionId ||
          t.sessions.has(sessionId),
      ),
    /** A new agent takes over on the next turn; the running turn, if any, finishes first. */
    setModel(threadId: string, model: string, agent?: AgentId): void {
      const thread = get(threadId);
      const from = chosenAgent(thread);
      if (agent && agent !== from) {
        runnerFor(agent);
        chooseAgent(thread, agent, thread.controller !== undefined);
        publish({ kind: "thread_agent", threadId, agent, from });
      }
      if (thread.model === model) return;
      thread.model = model;
      publish({ kind: "thread_model", threadId, model });
    },
    setEffort(threadId: string, effort: Effort | null): void {
      const thread = get(threadId);
      if ((thread.effort ?? null) === effort) return;
      thread.effort = effort ?? undefined;
      publish({ kind: "thread_effort", threadId, effort });
    },
    /** The space of a thread the user can write in. */
    spaceOf(threadId: string): string {
      const thread = get(threadId);
      assertMain(thread);
      return thread.spaceId ?? "";
    },
    /** Tells the agent something once it's free. */
    report(threadId: string, text: string): void {
      const thread = find(threadId);
      if (!thread) return;
      thread.reports.push(text);
      deliver(thread);
    },
    send(threadId: string, prompt: string, images: string[] = []): void {
      const thread = get(threadId);
      assertMain(thread);
      assertIdle(thread);
      void runInThread(thread, prompt, images);
    },
    /** Drops the message and all that came after it, sub-threads included. Files stay. */
    rewind(threadId: string, messageId: string): void {
      const thread = get(threadId);
      assertMain(thread);
      const { plan } = findPoint(thread, messageId);
      const kept = new Set<string | undefined>();
      for (const point of thread.points) {
        if (point.messageId === messageId) break;
        kept.add(point.messageId);
      }
      const dropped = childrenOf(thread).filter((t) => !kept.has(t.startedBy));
      for (const t of [thread, ...dropped]) assertIdle(t);
      clearSchedule(thread);
      thread.reports = [];
      for (const { id } of dropped) {
        threads.delete(id);
        publish({ kind: "thread_deleted", threadId: id });
      }
      rewind(thread, messageId);
      publish({ kind: "thread_rewound", threadId, messageId, plan });
      setStatus(thread, "idle");
    },
    /** The original thread, even one still working, isn't touched. */
    fork(threadId: string, messageId: string): string {
      const from = get(threadId);
      assertMain(from);
      const title = `Fork: ${from.title.replace(/^Fork: /, "")}`;
      const thread = copyThread(from, `th_${newId()}`, messageId, title);
      threads.set(thread.id, thread);
      publish({
        kind: "thread_forked",
        threadId: thread.id,
        fromId: threadId,
        messageId,
        title,
        plan: thread.plan,
        at: now(),
      });
      return thread.id;
    },
    async changes(threadId: string): Promise<RepoChanges[]> {
      return readThreadChanges(get(threadId));
    },
    async commit(threadId: string, message: string): Promise<Commit[]> {
      const thread = get(threadId);
      assertIdle(thread);
      const commits: Commit[] = [];
      for (const repo of await readThreadChanges(thread)) {
        const where = thread.repos.find((r) => r.name === repo.name);
        const files = repo.files.filter((f) => f.byThread);
        if (!where || files.length === 0) continue;
        const identity = thread.spaceId ? gitIdentity(thread.spaceId) : null;
        const sha =
          thread.mode === "worktree"
            ? await commitAll(where.path, message, identity)
            : await commitPaths(
                where.path,
                message,
                files.map((f) => f.path),
                identity,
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
    schedule(threadId: string, prompt: string, at: number): void {
      const thread = get(threadId);
      assertMain(thread);
      assertIdle(thread);
      if (thread.schedule) clearTimeout(thread.schedule.timer);
      arm(thread, at, prompt);
      publish({ kind: "thread_scheduled", threadId, at, prompt });
    },
    unschedule(threadId: string): void {
      const thread = get(threadId);
      clearSchedule(thread);
      if (thread.status === "paused") setStatus(thread, "idle");
      deliver(thread);
    },
    rename(threadId: string, title: string): void {
      const thread = get(threadId);
      thread.title = title;
      publish({ kind: "thread_renamed", threadId, title });
    },
    delete(threadId: string): void {
      const thread = get(threadId);
      const children = childrenOf(thread);
      for (const t of [thread, ...children]) assertIdle(t);
      if (thread.schedule) clearTimeout(thread.schedule.timer);
      for (const { id } of [...children, thread]) {
        threads.delete(id);
        publish({ kind: "thread_deleted", threadId: id });
        // After it's known to be gone, or a closing job's report would load it again.
        closeTerminals?.(id);
      }
    },
    interrupt(threadId: string): void {
      const thread = get(threadId);
      if (thread.parentId && !thread.stop) {
        throw rpcError("bad_request", "This one stops with its main thread. Stop that instead.");
      }
      for (const t of [thread, ...childrenOf(thread)]) {
        denyAll(t, "stopped");
        t.controller?.abort();
      }
    },
    approve(threadId: string, approvalId: string, answer: ApprovalAnswer): void {
      const thread = get(threadId);
      const { approval, request } = thread.pending.get(approvalId) ?? {};
      if (!approval || !request || !resolveApproval(thread, approvalId, answer, "user")) {
        throw rpcError("not_found", "That approval was already answered or has expired.");
      }
      const { decision, remember } = answer;
      if (decision !== "allow" || !remember || !approval.remember.includes(remember)) return;
      if (remember === "repo") {
        rememberCommand(rules, thread.repos, approval.toolName, approval.input);
      } else {
        rememberForSession(thread.allows, request);
        void answerCovered(thread);
      }
    },
    /** Applies from the thread's next turn. */
    setPermission(threadId: string, mode: AccessMode): void {
      const thread = get(threadId);
      checkPermission(thread.spaceId ?? "", mode);
      if (thread.permission === mode) return;
      thread.permission = mode;
      publishAccess(thread);
    },
    /** Applies from the thread's next turn. */
    setPlanning(threadId: string, on: boolean): void {
      const thread = get(threadId);
      if (thread.planning === on) return;
      thread.planning = on;
      publishAccess(thread);
    },
    approvePlan(threadId: string): void {
      const thread = get(threadId);
      assertIdle(thread);
      if (!thread.planning) {
        throw rpcError("bad_request", "This thread isn't in Plan mode.");
      }
      thread.planning = false;
      publishAccess(thread);
      void runInThread(thread, PLAN_APPROVED);
    },
  };
}

export type ThreadManager = ReturnType<typeof createThreadManager>;
