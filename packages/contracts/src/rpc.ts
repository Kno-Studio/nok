import { z } from "zod";
import { Commit, RepoChanges, ThreadMode, ThreadRepo } from "./changes.ts";
import { AgentEvent } from "./events.ts";
import { PROTOCOL_VERSION } from "./product.ts";
import { RepoInfo, RepoPaths, Space, SpaceName } from "./spaces.ts";

const Ok = z.object({ ok: z.literal(true) });
const ThreadId = z.string().min(1);
const SpaceId = z.string().min(1);
const Prompt = z.string().trim().min(1).max(100_000);

/** A model the agent can run, as the agent itself reports it. `default` means its own setting. */
export const AgentModel = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().nullable(),
  /** Older models, listed under "More models". */
  more: z.boolean(),
});
export type AgentModel = z.infer<typeof AgentModel>;
export const ModelId = z.string().min(1).max(100);

/** Whether the agent CLI is installed and signed in. `message` is one line of plain copy when not. */
export const AgentStatus = z.object({
  installed: z.boolean(),
  version: z.string().nullable(),
  signedIn: z.boolean(),
  message: z.string().nullable(),
  /** Models to offer, in menu order. */
  models: z.array(AgentModel),
});
export type AgentStatus = z.infer<typeof AgentStatus>;

/**
 * running: a turn is in progress. waiting: the turn is paused on an approval.
 * idle: the turn ended; your move. failed: the last turn errored.
 */
export const ThreadStatus = z.enum(["running", "waiting", "idle", "failed"]);
export type ThreadStatus = z.infer<typeof ThreadStatus>;

/** The agent asking to do something that needs the user's OK. */
export const Approval = z.object({
  id: z.string().min(1),
  toolName: z.string(),
  input: z.unknown(),
  /** The tool call this approves, when the agent says which. */
  toolCallId: z.string().nullable(),
  requestedAt: z.number(),
});
export type Approval = z.infer<typeof Approval>;

export const ApprovalDecision = z.enum(["allow", "deny"]);
export type ApprovalDecision = z.infer<typeof ApprovalDecision>;

/** Position in the daemon's push log; lets a reconnecting client skip what its snapshot covers. */
const Seq = z.number().int().nonnegative();

/** Daemon → client pushes about threads. A thread's pushes, replayed in order, rebuild it. */
export const ThreadPush = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("event"), seq: Seq, threadId: ThreadId, event: AgentEvent }),
  z.object({
    kind: z.literal("thread_status"),
    seq: Seq,
    threadId: ThreadId,
    status: ThreadStatus,
    /** When the current turn started (ms since epoch); null when idle or failed. */
    turnStartedAt: z.number().nullable(),
  }),
  /** Which space the thread belongs to. Sent when it starts (or when an older thread is adopted). */
  z.object({ kind: z.literal("thread_space"), seq: Seq, threadId: ThreadId, spaceId: SpaceId }),
  /** Where the thread works: its mode and repos. Sent before each turn that changes them. */
  z.object({
    kind: z.literal("thread_workspace"),
    seq: Seq,
    threadId: ThreadId,
    mode: ThreadMode,
    repos: z.array(ThreadRepo),
  }),
  /** The model the thread's next turns use. Sent at start and when the user switches. */
  z.object({ kind: z.literal("thread_model"), seq: Seq, threadId: ThreadId, model: ModelId }),
  /** Uncommitted changes, after edits and when a turn ends. Not saved; ask thread.changes. */
  z.object({
    kind: z.literal("thread_changes"),
    seq: Seq,
    threadId: ThreadId,
    repos: z.array(RepoChanges),
  }),
  z.object({
    kind: z.literal("thread_committed"),
    seq: Seq,
    threadId: ThreadId,
    commits: z.array(Commit),
  }),
  z.object({
    kind: z.literal("approval_requested"),
    seq: Seq,
    threadId: ThreadId,
    approval: Approval,
  }),
  z.object({
    kind: z.literal("approval_resolved"),
    seq: Seq,
    threadId: ThreadId,
    approvalId: z.string().min(1),
    decision: ApprovalDecision,
    /** user: answered in Nok. stopped: the user pressed Stop. ended: the turn ended first. */
    by: z.enum(["user", "stopped", "ended"]),
  }),
]);
export type ThreadPush = z.infer<typeof ThreadPush>;
/** A push before the log numbers it. */
export type UnsequencedPush = ThreadPush extends infer P
  ? P extends unknown
    ? Omit<P, "seq">
    : never
  : never;

/** Every RPC method: its params and its result. Add a method here first, then handle it in the daemon. */
export const rpcMethods = {
  ping: {
    params: z.object({}),
    result: z.object({ pong: z.literal(true), at: z.number() }),
  },
  hello: {
    params: z.object({ client: z.string().min(1) }),
    result: z.object({
      protocolVersion: z.literal(PROTOCOL_VERSION),
      daemonVersion: z.string(),
    }),
  },
  "agent.status": {
    params: z.object({}),
    result: AgentStatus,
  },
  "thread.start": {
    params: z.object({
      spaceId: SpaceId,
      prompt: Prompt,
      mode: ThreadMode.default("local"),
      model: ModelId.default("default"),
    }),
    result: z.object({ threadId: ThreadId }),
  },
  "thread.send": {
    params: z.object({ threadId: ThreadId, prompt: Prompt }),
    result: Ok,
  },
  "thread.interrupt": {
    params: z.object({ threadId: ThreadId }),
    result: Ok,
  },
  "thread.approve": {
    params: z.object({
      threadId: ThreadId,
      approvalId: z.string().min(1),
      decision: ApprovalDecision,
    }),
    result: Ok,
  },
  /** Switches the model for the thread's next turns. */
  "thread.model": {
    params: z.object({ threadId: ThreadId, model: ModelId }),
    result: Ok,
  },
  /** The thread's uncommitted changes, read from disk now. */
  "thread.changes": {
    params: z.object({ threadId: ThreadId }),
    result: z.object({ repos: z.array(RepoChanges) }),
  },
  /**
   * Commits the thread's changes in each repo. Local mode commits only files the thread
   * edited; worktree mode commits everything in the worktree.
   */
  "thread.commit": {
    params: z.object({ threadId: ThreadId, message: z.string().trim().min(1).max(10_000) }),
    result: z.object({ commits: z.array(Commit) }),
  },
  /** Worktree mode only: throws away the worktrees' uncommitted changes. */
  "thread.discard": {
    params: z.object({ threadId: ThreadId }),
    result: Ok,
  },
  /** Every thread's pushes so far, oldest first, so a client that (re)connects can catch up. */
  "threads.snapshot": {
    params: z.object({}),
    /** `seq`: the last push the snapshot includes (0 when empty). */
    result: z.object({ pushes: z.array(ThreadPush), seq: Seq }),
  },
  "spaces.list": {
    params: z.object({}),
    result: z.object({ spaces: z.array(Space) }),
  },
  "space.create": {
    params: z.object({ name: SpaceName, repoPaths: RepoPaths }),
    result: Space,
  },
  "space.update": {
    params: z.object({
      spaceId: SpaceId,
      name: SpaceName.optional(),
      repoPaths: RepoPaths.optional(),
    }),
    result: Space,
  },
  /** Hides the space and its threads. Never touches the repos on disk. */
  "space.remove": {
    params: z.object({ spaceId: SpaceId }),
    result: Ok,
  },
  /** Git repos from recent Claude Code sessions, most recent first. */
  "repos.suggest": {
    params: z.object({}),
    result: z.object({ repos: z.array(RepoInfo) }),
  },
  /** Checks a path is (inside) a git repo and returns the repo. bad_request when it isn't. */
  "repo.inspect": {
    params: z.object({ path: z.string().trim().min(1) }),
    result: RepoInfo,
  },
} as const;

export type RpcMethod = keyof typeof rpcMethods;
export type RpcParams<M extends RpcMethod> = z.infer<(typeof rpcMethods)[M]["params"]>;
export type RpcResult<M extends RpcMethod> = z.infer<(typeof rpcMethods)[M]["result"]>;

const RequestId = z.string().min(1);

const m = rpcMethods;

/** Client → daemon. One entry per method, so TypeScript narrows params by `method`. */
export const ClientRequest = z.discriminatedUnion("method", [
  z.object({ id: RequestId, method: z.literal("ping"), params: m.ping.params }),
  z.object({ id: RequestId, method: z.literal("hello"), params: m.hello.params }),
  z.object({ id: RequestId, method: z.literal("agent.status"), params: m["agent.status"].params }),
  z.object({ id: RequestId, method: z.literal("thread.start"), params: m["thread.start"].params }),
  z.object({ id: RequestId, method: z.literal("thread.send"), params: m["thread.send"].params }),
  z.object({
    id: RequestId,
    method: z.literal("thread.interrupt"),
    params: m["thread.interrupt"].params,
  }),
  z.object({
    id: RequestId,
    method: z.literal("thread.approve"),
    params: m["thread.approve"].params,
  }),
  z.object({
    id: RequestId,
    method: z.literal("thread.model"),
    params: m["thread.model"].params,
  }),
  z.object({
    id: RequestId,
    method: z.literal("thread.changes"),
    params: m["thread.changes"].params,
  }),
  z.object({
    id: RequestId,
    method: z.literal("thread.commit"),
    params: m["thread.commit"].params,
  }),
  z.object({
    id: RequestId,
    method: z.literal("thread.discard"),
    params: m["thread.discard"].params,
  }),
  z.object({
    id: RequestId,
    method: z.literal("threads.snapshot"),
    params: m["threads.snapshot"].params,
  }),
  z.object({ id: RequestId, method: z.literal("spaces.list"), params: m["spaces.list"].params }),
  z.object({ id: RequestId, method: z.literal("space.create"), params: m["space.create"].params }),
  z.object({ id: RequestId, method: z.literal("space.update"), params: m["space.update"].params }),
  z.object({ id: RequestId, method: z.literal("space.remove"), params: m["space.remove"].params }),
  z.object({
    id: RequestId,
    method: z.literal("repos.suggest"),
    params: m["repos.suggest"].params,
  }),
  z.object({ id: RequestId, method: z.literal("repo.inspect"), params: m["repo.inspect"].params }),
]);
export type ClientRequest = z.infer<typeof ClientRequest>;

export const RpcErrorCode = z.enum(["bad_request", "not_found", "busy", "internal"]);
export type RpcErrorCode = z.infer<typeof RpcErrorCode>;

/** Daemon → client: a reply to a request, or a push. */
export const ServerMessage = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("result"), id: RequestId, result: z.unknown() }),
  z.object({
    kind: z.literal("error"),
    id: RequestId.nullable(),
    error: z.object({ code: RpcErrorCode, message: z.string() }),
  }),
  ...ThreadPush.options,
  /** Every space, after any change; not part of the thread log. */
  z.object({ kind: z.literal("spaces_changed"), spaces: z.array(Space) }),
]);
export type ServerMessage = z.infer<typeof ServerMessage>;
