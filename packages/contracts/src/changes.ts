import { z } from "zod";

export const ThreadMode = z.enum(["local", "worktree"]);
export type ThreadMode = z.infer<typeof ThreadMode>;

export const ThreadRepo = z.object({
  name: z.string().min(1),
  repoPath: z.string().min(1),
  path: z.string().min(1),
  branch: z.string().nullable(),
});
export type ThreadRepo = z.infer<typeof ThreadRepo>;

export const FileStatus = z.enum(["added", "modified", "deleted", "renamed"]);
export type FileStatus = z.infer<typeof FileStatus>;

export const ChangedFile = z.object({
  path: z.string().min(1),
  status: FileStatus,
  additions: z.number().int().nonnegative().nullable(),
  deletions: z.number().int().nonnegative().nullable(),
  patch: z.string(),
  byThread: z.boolean(),
});
export type ChangedFile = z.infer<typeof ChangedFile>;

export const RepoChanges = z.object({
  name: z.string().min(1),
  branch: z.string().nullable(),
  files: z.array(ChangedFile),
});
export type RepoChanges = z.infer<typeof RepoChanges>;

export const Commit = z.object({ repo: z.string().min(1), sha: z.string().min(7) });
export type Commit = z.infer<typeof Commit>;
