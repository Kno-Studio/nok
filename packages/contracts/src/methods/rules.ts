import { z } from "zod";
import { Ok, SpaceId } from "../common.ts";
import { AllowRule, RepoRules } from "../permissions.ts";

export const ruleMethods = {
  "rules.list": {
    params: z.object({ spaceId: SpaceId }),
    result: z.object({ repos: z.array(RepoRules) }),
  },
  "rule.remove": {
    params: z.object({ repoPath: z.string().min(1), rule: AllowRule }),
    result: Ok,
  },
  /** Trust is kept in Nok's own database, so a repo can't mark itself trusted. */
  "repo.trust": {
    params: z.object({ path: z.string().min(1), trusted: z.boolean() }),
    result: Ok,
  },
} as const;
