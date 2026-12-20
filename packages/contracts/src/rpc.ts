import { z } from "zod";
import { Commit, RepoChanges, ThreadMode, ThreadRepo } from "./changes.ts";
import { AgentEvent } from "./events.ts";
import { PROTOCOL_VERSION } from "./product.ts";
import { RepoInfo, RepoPaths, Space, SpaceName } from "./spaces.ts";

const Ok = z.object({ ok: z.literal(true) });
const ThreadId = z.string().min(1);
const SpaceId = z.string().min(1);
const Prompt = z.string().trim().min(1).max(100_000);

export const AgentModel = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().nullable(),
  more: z.boolean(),
});
export type AgentModel = z.infer<typeof AgentModel>;
export const ModelId = z.string().min(1).max(100);

export const AgentStatus = z.object({
  installed: z.boolean(),
  version: z.string().nullable(),
  signedIn: z.boolean(),
  message: z.string().nullable(),
  models: z.array(AgentModel),
  plan: z.string().nullable(),
});
export type AgentStatus = z.infer<typeof AgentStatus>;

export const ThreadStatus = z.enum(["running", "waiting", "idle", "failed", "paused"]);

export const AgentSession = z.object({
  id: z.string().min(1),
  cwd: z.string(),
  title: z.string(),
  updatedAt: z.number(),
});
export type AgentSession = z.infer<typeof AgentSession>;

const Resume = z.object({
  sessionId: z.string().min(1),
  cwd: z.string(),
  title: z.string(),
  updatedAt: z.number(),
});
export type Resume = z.infer<typeof Resume>;

export const RepoFile = z.object({ repo: z.string(), path: z.string() });
export type RepoFile = z.infer<typeof RepoFile>;
export type ThreadStatus = z.infer<typeof ThreadStatus>;

export const Approval = z.object({
  id: z.string().min(1),
  toolName: z.string(),
  input: z.unknown(),
  toolCallId: z.string().nullable(),
  requestedAt: z.number(),
});
export type Approval = z.infer<typeof Approval>;

export const ApprovalDecision = z.enum(["allow", "deny"]);
export type ApprovalDecision = z.infer<typeof ApprovalDecision>;

const Seq = z.number().int().nonnegative();

export const ThreadPush = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("event"), seq: Seq, threadId: ThreadId, event: AgentEvent }),
  z.object({
    kind: z.literal("thread_status"),
    seq: Seq,
    threadId: ThreadId,
    status: ThreadStatus,
    turnStartedAt: z.number().nullable(),
    at: z.number().optional(),
  }),
  z.object({ kind: z.literal("thread_space"), seq: Seq, threadId: ThreadId, spaceId: SpaceId }),
  z.object({
    kind: z.literal("thread_workspace"),
    seq: Seq,
    threadId: ThreadId,
    mode: ThreadMode,
    repos: z.array(ThreadRepo),
  }),
  z.object({ kind: z.literal("thread_model"), seq: Seq, threadId: ThreadId, model: ModelId }),
  z.object({ kind: z.literal("thread_resumed"), seq: Seq, threadId: ThreadId, ...Resume.shape }),
  z.object({ kind: z.literal("thread_renamed"), seq: Seq, threadId: ThreadId, title: z.string() }),
  z.object({ kind: z.literal("thread_deleted"), seq: Seq, threadId: ThreadId }),
  z.object({
    kind: z.literal("thread_scheduled"),
    seq: Seq,
    threadId: ThreadId,
    at: z.number().nullable(),
    prompt: z.string().nullable(),
  }),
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
    by: z.enum(["user", "stopped", "ended"]),
  }),
]);
export type ThreadPush = z.infer<typeof ThreadPush>;
export type UnsequencedPush = ThreadPush extends infer P
  ? P extends unknown
    ? Omit<P, "seq">
    : never
  : never;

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
      resume: Resume.optional(),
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
  "thread.model": {
    params: z.object({ threadId: ThreadId, model: ModelId }),
    result: Ok,
  },
  "thread.changes": {
    params: z.object({ threadId: ThreadId }),
    result: z.object({ repos: z.array(RepoChanges) }),
  },
  "thread.commit": {
    params: z.object({ threadId: ThreadId, message: z.string().trim().min(1).max(10_000) }),
    result: z.object({ commits: z.array(Commit) }),
  },
  "thread.discard": {
    params: z.object({ threadId: ThreadId }),
    result: Ok,
  },
  "thread.schedule": {
    params: z.object({ threadId: ThreadId, prompt: Prompt, at: z.number() }),
    result: Ok,
  },
  "thread.unschedule": {
    params: z.object({ threadId: ThreadId }),
    result: Ok,
  },
  "thread.rename": {
    params: z.object({ threadId: ThreadId, title: z.string().trim().min(1).max(200) }),
    result: Ok,
  },
  "thread.delete": {
    params: z.object({ threadId: ThreadId }),
    result: Ok,
  },
  "history.summary": {
    params: z.object({}),
    result: z.object({ sessions: z.number(), projects: z.number() }),
  },
  "history.sessions": {
    params: z.object({ spaceId: SpaceId }),
    result: z.object({ sessions: z.array(AgentSession) }),
  },
  "repo.files": {
    params: z.object({ spaceId: SpaceId }),
    result: z.object({ files: z.array(RepoFile), truncated: z.boolean() }),
  },
  "threads.snapshot": {
    params: z.object({}),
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
  "repos.suggest": {
    params: z.object({}),
    result: z.object({ repos: z.array(RepoInfo) }),
  },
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
  z.object({
    id: RequestId,
    method: z.literal("thread.schedule"),
    params: m["thread.schedule"].params,
  }),
  z.object({
    id: RequestId,
    method: z.literal("thread.unschedule"),
    params: m["thread.unschedule"].params,
  }),
  z.object({
    id: RequestId,
    method: z.literal("thread.rename"),
    params: m["thread.rename"].params,
  }),
  z.object({
    id: RequestId,
    method: z.literal("thread.delete"),
    params: m["thread.delete"].params,
  }),
  z.object({
    id: RequestId,
    method: z.literal("history.summary"),
    params: m["history.summary"].params,
  }),
  z.object({
    id: RequestId,
    method: z.literal("history.sessions"),
    params: m["history.sessions"].params,
  }),
  z.object({ id: RequestId, method: z.literal("repo.files"), params: m["repo.files"].params }),
]);
export type ClientRequest = z.infer<typeof ClientRequest>;

export const RpcErrorCode = z.enum(["bad_request", "not_found", "busy", "internal"]);
export type RpcErrorCode = z.infer<typeof RpcErrorCode>;

export const ServerMessage = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("result"), id: RequestId, result: z.unknown() }),
  z.object({
    kind: z.literal("error"),
    id: RequestId.nullable(),
    error: z.object({ code: RpcErrorCode, message: z.string() }),
  }),
  ...ThreadPush.options,
  z.object({ kind: z.literal("spaces_changed"), spaces: z.array(Space) }),
]);
export type ServerMessage = z.infer<typeof ServerMessage>;
