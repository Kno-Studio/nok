import { z } from "zod";
import { AgentQuestion } from "./questions.ts";

export const ThreadStatus = z.enum(["running", "waiting", "idle", "failed", "paused"]);
export type ThreadStatus = z.infer<typeof ThreadStatus>;

export const RepoFile = z.object({ repo: z.string(), path: z.string() });
export type RepoFile = z.infer<typeof RepoFile>;

/** How long an allow can last beyond this once: until Nok restarts, or as a rule in the repo. */
export const RememberScope = z.enum(["session", "repo"]);
export type RememberScope = z.infer<typeof RememberScope>;

export const Approval = z.object({
  id: z.string().min(1),
  toolName: z.string(),
  input: z.unknown(),
  toolCallId: z.string().nullable(),
  requestedAt: z.number(),
  remember: z.array(RememberScope).default([]),
  /** Set when the agent wants answers rather than permission. */
  questions: z.array(AgentQuestion).optional(),
});
export type Approval = z.infer<typeof Approval>;

export const ApprovalDecision = z.enum(["allow", "deny"]);
export type ApprovalDecision = z.infer<typeof ApprovalDecision>;
