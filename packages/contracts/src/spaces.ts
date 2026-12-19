import { z } from "zod";

/** A git repo on disk, as the daemon found it. */
export const RepoInfo = z.object({
  /** Absolute path to the repo's top folder. */
  path: z.string().min(1),
  /** Folder name, shown in the UI and used to label search results. */
  name: z.string().min(1),
  /** Current branch; null when HEAD is detached. */
  branch: z.string().nullable(),
});
export type RepoInfo = z.infer<typeof RepoInfo>;

/** A named group of repos that make up one system. The first repo is the working folder. */
export const Space = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  repos: z.array(RepoInfo),
});
export type Space = z.infer<typeof Space>;

export const SpaceName = z.string().trim().min(1).max(80);
export const RepoPaths = z.array(z.string().trim().min(1)).min(1).max(20);
