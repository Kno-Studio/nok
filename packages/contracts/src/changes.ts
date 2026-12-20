import { z } from "zod";

/**
 * Where a thread edits files. local: in the user's own checkout, on its current branch.
 * worktree: in a git worktree of its own under ~/.nok/worktrees, on a nok/… branch.
 */
export const ThreadMode = z.enum(["local", "worktree"]);
export type ThreadMode = z.infer<typeof ThreadMode>;

/** One repo as a thread works in it. */
export const ThreadRepo = z.object({
  /** Label used in the UI and in `repo/path` names. */
  name: z.string().min(1),
  /** The user's checkout. */
  repoPath: z.string().min(1),
  /** Where the agent works: the checkout itself (local) or the thread's worktree. */
  path: z.string().min(1),
  /** The branch commits land on; null when HEAD is detached. */
  branch: z.string().nullable(),
});
export type ThreadRepo = z.infer<typeof ThreadRepo>;

export const FileStatus = z.enum(["added", "modified", "deleted", "renamed"]);
export type FileStatus = z.infer<typeof FileStatus>;

/** One changed file, relative to its repo. */
export const ChangedFile = z.object({
  path: z.string().min(1),
  status: FileStatus,
  /** null for binary files. */
  additions: z.number().int().nonnegative().nullable(),
  deletions: z.number().int().nonnegative().nullable(),
  /** Unified diff for the file; empty for binary files or when it was too large to show. */
  patch: z.string(),
  /** True when the thread edited it. In local mode, other changes are the user's own. */
  byThread: z.boolean(),
});
export type ChangedFile = z.infer<typeof ChangedFile>;

/** Uncommitted changes in one of the thread's repos. */
export const RepoChanges = z.object({
  name: z.string().min(1),
  branch: z.string().nullable(),
  files: z.array(ChangedFile),
});
export type RepoChanges = z.infer<typeof RepoChanges>;

export const Commit = z.object({ repo: z.string().min(1), sha: z.string().min(7) });
export type Commit = z.infer<typeof Commit>;
