import { z } from "zod";
import { AgentId, ModelId, Resume } from "../agent.ts";
import { Commit, RepoChanges, ThreadMode } from "../changes.ts";
import { Ok, Prompt, Seq, SpaceId, ThreadId } from "../common.ts";
import { ThreadPush } from "../pushes.ts";
import { ApprovalDecision } from "../thread.ts";

export const threadMethods = {
  "thread.start": {
    params: z.object({
      spaceId: SpaceId,
      prompt: Prompt,
      mode: ThreadMode.default("local"),
      agent: AgentId.default("claude"),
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
    /** A different agent takes over on the next turn, in a new session seeded with a handoff. */
    params: z.object({ threadId: ThreadId, model: ModelId, agent: AgentId.optional() }),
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
  "threads.snapshot": {
    params: z.object({}),
    result: z.object({ pushes: z.array(ThreadPush), seq: Seq }),
  },
} as const;
