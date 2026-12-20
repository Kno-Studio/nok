import { z } from "zod";
import { AgentId } from "./agent.ts";

export const ProfileId = z.string().min(1);
export const DEFAULT_PROFILE_ID = "pr_personal";

export const GitIdentity = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(320),
});
export type GitIdentity = z.infer<typeof GitIdentity>;

export const Profile = z.object({
  id: ProfileId,
  name: z.string().min(1),
  git: GitIdentity.nullable(),
  agent: AgentId,
  /** Where this profile's memory lives; read after GLOBAL.md when a thread starts. */
  memoryPath: z.string().min(1),
});
export type Profile = z.infer<typeof Profile>;

export const ProfileName = z.string().trim().min(1).max(40);
