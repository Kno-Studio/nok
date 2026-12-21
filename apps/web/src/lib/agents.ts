import type { RateLimitView } from "@nok/client-runtime";
import { AGENT_NAMES, type AgentId, type AgentStatus, type AgentStatuses } from "@nok/contracts";

/** The app a session or skill came from. AGENT_NAMES is the agent itself. */
export const AGENT_APPS: Record<AgentId, string> = { claude: "Claude Code", codex: "Codex" };

export const isReady = (status: AgentStatus | null | undefined) =>
  Boolean(status?.installed && status.signedIn);

/** The other agent, if it's ready to take over a thread. */
export function otherReady(agents: AgentStatuses | null, agent: AgentId): AgentId | null {
  const other: AgentId = agent === "claude" ? "codex" : "claude";
  return isReady(agents?.[other]) ? other : null;
}

export const planName = (agents: AgentStatuses | null, agent: AgentId) =>
  agents?.[agent]?.plan ?? AGENT_NAMES[agent];

/** Percent of the window used, or null when the agent didn't say or the window has since reset. */
export function currentUsage(limit: RateLimitView | undefined, now = Date.now()): number | null {
  if (!limit || (limit.resetsAt !== null && limit.resetsAt <= now)) return null;
  return limit.usedPercent;
}
