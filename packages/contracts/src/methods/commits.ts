import { z } from "zod";
import { SpaceId, ThreadId } from "../common.ts";

export const CommitRef = z.object({
  name: z.string(),
  kind: z.enum(["branch", "remote", "tag"]),
});
export type CommitRef = z.infer<typeof CommitRef>;

export const LogCommit = z.object({
  sha: z.string(),
  /** The branch it was made on comes first, then what it merged. */
  parents: z.array(z.string()),
  subject: z.string(),
  author: z.string(),
  at: z.number(),
  /** What's checked out. */
  head: z.boolean(),
  refs: z.array(CommitRef),
});
export type LogCommit = z.infer<typeof LogCommit>;

export const CommitDetails = z.object({
  /** The message below its first line. */
  body: z.string(),
  /** Against its first parent. Binary files have no counts. */
  files: z.array(
    z.object({
      path: z.string(),
      additions: z.number().nullable(),
      deletions: z.number().nullable(),
    }),
  ),
});
export type CommitDetails = z.infer<typeof CommitDetails>;

/** One of the space's repos, or the thread's worktree of it. */
const RepoScope = {
  spaceId: SpaceId,
  threadId: ThreadId.nullable(),
  repo: z.string().min(1),
};

export const commitMethods = {
  /** Newest first, children before parents: the branch, its upstream and the main one, or all. */
  "commits.list": {
    params: z.object({
      ...RepoScope,
      all: z.boolean().default(false),
      limit: z.number().int().min(1).max(5000).default(200),
    }),
    result: z.object({ commits: z.array(LogCommit), more: z.boolean() }),
  },
  "commits.read": {
    params: z.object({ ...RepoScope, sha: z.string().regex(/^[0-9a-f]{40,64}$/) }),
    result: CommitDetails,
  },
} as const;
