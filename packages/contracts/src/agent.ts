import { z } from "zod";

/** Open on purpose: the daemon says which agents exist, so a new one needs no change here. */
export const AgentId = z
  .string()
  .max(40)
  .regex(/^[a-z][a-z0-9-]*$/);
export type AgentId = z.infer<typeof AgentId>;
export const DEFAULT_AGENT: AgentId = "claude";

/** `name` is the agent, `app` the product its sessions and updates belong to. */
const BUILT_IN = new Map<AgentId, { name: string; app: string }>([
  ["claude", { name: "Claude", app: "Claude Code" }],
  ["codex", { name: "Codex", app: "Codex" }],
  ["antigravity", { name: "Antigravity", app: "Antigravity" }],
  ["grok", { name: "Grok Build", app: "Grok Build" }],
]);
export const BUILT_IN_AGENTS: readonly AgentId[] = [...BUILT_IN.keys()];
export const agentName = (id: AgentId): string => BUILT_IN.get(id)?.name ?? id;
export const agentApp = (id: AgentId): string => BUILT_IN.get(id)?.app ?? id;

/** How hard a model thinks, in its agent's own words: each model lists the levels it has. */
export const Effort = z
  .string()
  .max(20)
  .regex(/^[a-z]+$/);
export type Effort = z.infer<typeof Effort>;

export const AgentModel = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().nullable(),
  more: z.boolean(),
  /** Lowest first. Missing when the effort can't be chosen. */
  efforts: z.array(Effort).optional(),
  /** What it uses when none is chosen, if the agent says. */
  defaultEffort: Effort.optional(),
});
export type AgentModel = z.infer<typeof AgentModel>;
export const ModelId = z.string().min(1).max(100);

export const AgentStatus = z.object({
  installed: z.boolean(),
  version: z.string().nullable(),
  signedIn: z.boolean(),
  message: z.string().nullable(),
  /** The one command that fixes `message`, to copy, or run with `terminal.run`. */
  fix: z.string().nullable(),
  /** A newer release of the CLI, and the command that installs it. New models often need one. */
  update: z.object({ version: z.string(), command: z.string() }).nullable(),
  models: z.array(AgentModel),
  plan: z.string().nullable(),
  /** It says how much of its plan is left, so there is something to show for it. */
  reportsLimits: z.boolean(),
});
export type AgentStatus = z.infer<typeof AgentStatus>;

/** Every agent the daemon knows, in the order to list them. */
export const AgentStatuses = z.record(AgentId, AgentStatus);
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
  agent: AgentId.default(DEFAULT_AGENT),
  sessionId: z.string().min(1),
  cwd: z.string(),
  title: z.string(),
  updatedAt: z.number(),
});
export type Resume = z.infer<typeof Resume>;
