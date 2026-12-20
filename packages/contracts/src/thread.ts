import { z } from "zod";

export const ThreadStatus = z.enum(["running", "waiting", "idle", "failed", "paused"]);
export type ThreadStatus = z.infer<typeof ThreadStatus>;

export const RepoFile = z.object({ repo: z.string(), path: z.string() });
export type RepoFile = z.infer<typeof RepoFile>;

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
