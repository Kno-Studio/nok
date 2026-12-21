import { z } from "zod";
import { AgentId } from "../agent.ts";

/** A CLAUDE.md or AGENTS.md at a repo's root. Nok shows it and leaves it where it is. */
export const MemoryFile = z.object({
  repo: z.string(),
  path: z.string(),
  file: z.enum(["CLAUDE.md", "AGENTS.md"]),
  preview: z.string(),
});
export type MemoryFile = z.infer<typeof MemoryFile>;

export const AgentSkill = z.object({
  agent: AgentId,
  name: z.string(),
  description: z.string().nullable(),
  path: z.string(),
  /** A skill of this name is already in ~/.nok/skills. */
  imported: z.boolean(),
});
export type AgentSkill = z.infer<typeof AgentSkill>;

export const setupMethods = {
  "setup.scan": {
    params: z.object({}),
    result: z.object({ memory: z.array(MemoryFile), skills: z.array(AgentSkill) }),
  },
  /** Copies skills from the last scan into ~/.nok/skills. Other paths are refused. */
  "skills.import": {
    params: z.object({ paths: z.array(z.string().min(1)).min(1).max(200) }),
    result: z.object({ skills: z.array(AgentSkill) }),
  },
} as const;
