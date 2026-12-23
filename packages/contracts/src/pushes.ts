import { z } from "zod";
import { AgentId, Effort, ModelId, Resume } from "./agent.ts";
import { Commit, RepoChanges, ThreadMode, ThreadRepo } from "./changes.ts";
import { Seq, SpaceId, ThreadId } from "./common.ts";
import { AgentEvent, PlanStep } from "./events.ts";
import { PermissionMode } from "./permissions.ts";
import { Approval, ApprovalDecision, ThreadStatus } from "./thread.ts";

export const ThreadPush = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("event"), seq: Seq, threadId: ThreadId, event: AgentEvent }),
  z.object({
    kind: z.literal("thread_status"),
    seq: Seq,
    threadId: ThreadId,
    status: ThreadStatus,
    turnStartedAt: z.number().nullable(),
    at: z.number().optional(),
    /** How long the turn took, when this status ends one. */
    workedMs: z.number().nonnegative().optional(),
  }),
  /** Sent first for a thread an agent started: `toolCallId` is the call in the parent that did. */
  z.object({
    kind: z.literal("thread_parent"),
    seq: Seq,
    threadId: ThreadId,
    parentId: ThreadId,
    toolCallId: z.string(),
    /** False when it can only be stopped along with its parent. */
    canStop: z.boolean(),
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
  z.object({
    kind: z.literal("thread_effort"),
    seq: Seq,
    threadId: ThreadId,
    effort: Effort.nullable(),
  }),
  z.object({
    kind: z.literal("thread_permission"),
    seq: Seq,
    threadId: ThreadId,
    mode: PermissionMode,
    planning: z.boolean().optional(),
  }),
  /** The agent that runs the next turn. `from` is null when the thread starts. */
  z.object({
    kind: z.literal("thread_agent"),
    seq: Seq,
    threadId: ThreadId,
    agent: AgentId,
    from: AgentId.nullable(),
  }),
  z.object({ kind: z.literal("thread_resumed"), seq: Seq, threadId: ThreadId, ...Resume.shape }),
  z.object({ kind: z.literal("thread_renamed"), seq: Seq, threadId: ThreadId, title: z.string() }),
  /** Drops this message and everything after it. `plan` is the one from before it. */
  z.object({
    kind: z.literal("thread_rewound"),
    seq: Seq,
    threadId: ThreadId,
    messageId: z.string(),
    plan: z.array(PlanStep).nullable(),
  }),
  /** Sent first for a thread that starts as a copy of another, up to but without `messageId`. */
  z.object({
    kind: z.literal("thread_forked"),
    seq: Seq,
    threadId: ThreadId,
    fromId: ThreadId,
    messageId: z.string(),
    title: z.string(),
    plan: z.array(PlanStep).nullable(),
    at: z.number(),
  }),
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
    /** What the user said with it: why not, or their answers. */
    reply: z.string().optional(),
  }),
]);
export type ThreadPush = z.infer<typeof ThreadPush>;
export type UnsequencedPush = ThreadPush extends infer P
  ? P extends unknown
    ? Omit<P, "seq">
    : never
  : never;
