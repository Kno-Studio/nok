import { z } from "zod";
import { SpaceId } from "../common.ts";

export const PullState = z.enum(["open", "draft", "merged", "closed"]);
export type PullState = z.infer<typeof PullState>;

export const PullChecks = z.enum(["passing", "failing", "pending"]);
export type PullChecks = z.infer<typeof PullChecks>;

export const PullRequest = z.object({
  url: z.url(),
  /** Owner and name, as on GitHub. */
  repo: z.string(),
  number: z.number().int().positive(),
  title: z.string(),
  state: PullState,
  branch: z.string(),
  author: z.string(),
  additions: z.number().int().nonnegative(),
  deletions: z.number().int().nonnegative(),
  updatedAt: z.number(),
  /** Null when there are none, or the pull request is no longer open. */
  checks: PullChecks.nullable(),
});
export type PullRequest = z.infer<typeof PullRequest>;

export const RepoPulls = z.object({
  /** The folder it came from. */
  path: z.string(),
  pulls: z.array(PullRequest),
  /** Why there is no list, and the command that fixes it if there is one. */
  problem: z.object({ message: z.string(), fix: z.string().nullable() }).nullable(),
});
export type RepoPulls = z.infer<typeof RepoPulls>;

export const pullMethods = {
  /** The latest pull requests of a space's GitHub repos; folders without one are left out. */
  "pulls.list": {
    params: z.object({ spaceId: SpaceId, fresh: z.boolean().default(false) }),
    result: z.object({ repos: z.array(RepoPulls) }),
  },
} as const;
