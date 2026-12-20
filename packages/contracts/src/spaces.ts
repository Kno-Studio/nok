import { z } from "zod";

export const RepoInfo = z.object({
  path: z.string().min(1),
  name: z.string().min(1),
  branch: z.string().nullable(),
});
export type RepoInfo = z.infer<typeof RepoInfo>;

export const Space = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  repos: z.array(RepoInfo),
});
export type Space = z.infer<typeof Space>;

export const SpaceName = z.string().trim().min(1).max(80);
export const RepoPaths = z.array(z.string().trim().min(1)).min(1).max(20);
