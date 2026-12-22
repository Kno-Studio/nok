import { z } from "zod";

export const AgentId = z.enum(["claude", "codex"]);
export type AgentId = z.infer<typeof AgentId>;
export const AGENT_IDS = AgentId.options;
export const AGENT_NAMES: Record<AgentId, string> = { claude: "Claude", codex: "Codex" };

export const AgentModel = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().nullable(),
  more: z.boolean(),
});
export type AgentModel = z.infer<typeof AgentModel>;
export const ModelId = z.string().min(1).max(100);

export const AgentStatus = z.object({
  installed: z.boolean(),
  version: z.string().nullable(),
  signedIn: z.boolean(),
  message: z.string().nullable(),
  /** The one command that fixes `message`, to copy into a terminal. */
  fix: z.string().nullable(),
  /** A newer release of the CLI, and the command that installs it. New models often need one. */
  update: z.object({ version: z.string(), command: z.string() }).nullable(),
  models: z.array(AgentModel),
  plan: z.string().nullable(),
});
export type AgentStatus = z.infer<typeof AgentStatus>;

export const AgentStatuses = z.object({ claude: AgentStatus, codex: AgentStatus });
export type AgentStatuses = z.infer<typeof AgentStatuses>;

export const AgentSession = z.object({
  agent: AgentId,
  id: z.string().min(1),
  cwd: z.string(),
  title: z.string(),
  updatedAt: z.number(),
});
export type AgentSession = z.infer<typeof AgentSession>;

export const Resume = z.object({
  // Threads resumed before Codex sessions were listed have no agent stored.
  agent: AgentId.default("claude"),
  sessionId: z.string().min(1),
  cwd: z.string(),
  title: z.string(),
  updatedAt: z.number(),
});
export type Resume = z.infer<typeof Resume>;
