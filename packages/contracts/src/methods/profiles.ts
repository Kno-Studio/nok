import { z } from "zod";
import { AgentId, DEFAULT_AGENT } from "../agent.ts";
import { Ok } from "../common.ts";
import { GitIdentity, Profile, ProfileId, ProfileName } from "../profiles.ts";

export const profileMethods = {
  "profiles.list": {
    params: z.object({}),
    result: z.object({ profiles: z.array(Profile) }),
  },
  "profile.create": {
    params: z.object({
      name: ProfileName,
      git: GitIdentity.nullable().default(null),
      agent: AgentId.default(DEFAULT_AGENT),
    }),
    result: Profile,
  },
  "profile.update": {
    params: z.object({
      profileId: ProfileId,
      name: ProfileName.optional(),
      git: GitIdentity.nullable().optional(),
      agent: AgentId.optional(),
    }),
    result: Profile,
  },
  /** Refused while the profile still has spaces, and for the last profile. */
  "profile.remove": {
    params: z.object({ profileId: ProfileId }),
    result: Ok,
  },
} as const;
