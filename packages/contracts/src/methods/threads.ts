import { z } from "zod";
import { AgentId, DEFAULT_AGENT, Effort, ModelId, Resume } from "../agent.ts";
import { Images } from "../attachments.ts";
import { Commit, RepoChanges, ThreadMode } from "../changes.ts";
import { Ok, Prompt, Seq, SpaceId, ThreadId } from "../common.ts";
import { LimitWindow } from "../events.ts";
import { AccessMode } from "../permissions.ts";
import { ThreadPush } from "../pushes.ts";
import { QuestionAnswers } from "../questions.ts";
import { ApprovalDecision, RememberScope } from "../thread.ts";
import { ThreadHead } from "../thread-head.ts";

/** Text, images or both: a message needs one of them. */
const Message = {
  prompt: z.string().trim().max(100_000),
  images: Images.default([]),
};
const hasContent = (m: { prompt: string; images: string[] }) =>
  m.prompt.length > 0 || m.images.length > 0;
const EMPTY = { message: "Write something or add an image." };

export const threadMethods = {
  "thread.start": {
    params: z
      .object({
        spaceId: SpaceId,
        ...Message,
        mode: ThreadMode.default("local"),
        agent: AgentId.default(DEFAULT_AGENT),
        model: ModelId.default("default"),
        effort: Effort.nullable().default(null),
        resume: Resume.optional(),
        permission: AccessMode.default("auto"),
        planning: z.boolean().default(false),
      })
      .refine(hasContent, EMPTY),
    result: z.object({ threadId: ThreadId }),
  },
  "thread.send": {
    params: z.object({ threadId: ThreadId, ...Message }).refine(hasContent, EMPTY),
    result: Ok,
  },
  /** Takes the thread back to before one of the user's messages. Files stay as they are. */
  "thread.rewind": {
    params: z.object({ threadId: ThreadId, messageId: z.string().min(1) }),
    result: Ok,
  },
  /** Starts a thread that knows everything from before one of the user's messages. */
  "thread.fork": {
    params: z.object({ threadId: ThreadId, messageId: z.string().min(1) }),
    result: z.object({ threadId: ThreadId }),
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
      /** With allow: how long it lasts, out of what the approval offers. */
      remember: RememberScope.nullable().default(null),
      /** With deny: what the agent should know or do instead. */
      reason: z.string().trim().max(10_000).optional(),
      /** With allow, when the agent asked questions. */
      answers: QuestionAnswers.optional(),
    }),
    result: Ok,
  },
  /** Applies from the next action. Full access needs every repo in the space trusted. */
  "thread.permission": {
    params: z.object({ threadId: ThreadId, mode: AccessMode }),
    result: Ok,
  },
  /** While on, the agent only reads and proposes a plan. */
  "thread.planning": {
    params: z.object({ threadId: ThreadId, on: z.boolean() }),
    result: Ok,
  },
  /** Stops planning and asks the agent to carry the plan out, with the thread's own access. */
  "thread.approvePlan": {
    params: z.object({ threadId: ThreadId }),
    result: Ok,
  },
  "thread.model": {
    /** A different agent takes over on the next turn, in a new session seeded with a handoff. */
    params: z.object({ threadId: ThreadId, model: ModelId, agent: AgentId.optional() }),
    result: Ok,
  },
  /** From the next turn. Null leaves it to the agent. */
  "thread.effort": {
    params: z.object({ threadId: ThreadId, effort: Effort.nullable() }),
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
  /** Every thread, newest first, without transcripts. `seq` is the last push they include. */
  "threads.list": {
    params: z.object({}),
    result: z.object({
      threads: z.array(ThreadHead),
      /** Each agent's plan limits, as last reported. */
      usage: z.record(AgentId, z.array(LimitWindow)),
      seq: Seq,
    }),
  },
  /** What one thread is rebuilt from: its own pushes, and those a fork was copied from. */
  "thread.events": {
    params: z.object({ threadId: ThreadId }),
    result: z.object({ pushes: z.array(ThreadPush), seq: Seq }),
  },
} as const;
