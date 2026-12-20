import { AGENT_NAMES, type AgentId, type AgentStatus, type AgentStatuses } from "@nok/contracts";

export const isReady = (status: AgentStatus | null | undefined) =>
  Boolean(status?.installed && status.signedIn);

/** The other agent, if it's ready to take over a thread. */
export function otherReady(agents: AgentStatuses | null, agent: AgentId): AgentId | null {
  const other: AgentId = agent === "claude" ? "codex" : "claude";
  return isReady(agents?.[other]) ? other : null;
}

export const planName = (agents: AgentStatuses | null, agent: AgentId) =>
  agents?.[agent]?.plan ?? AGENT_NAMES[agent];
