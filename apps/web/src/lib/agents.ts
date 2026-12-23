import {
  type AgentId,
  type AgentModel,
  type AgentStatus,
  type AgentStatuses,
  agentName,
  BUILT_IN_AGENTS,
  type LimitWindow,
} from "@nok/contracts";

/** The daemon's list; until it answers, the built-in agents, to show as loading. */
export const agentIds = (agents: AgentStatuses | null): readonly AgentId[] =>
  agents ? Object.keys(agents) : BUILT_IN_AGENTS;

export const isReady = (status: AgentStatus | null | undefined) =>
  Boolean(status?.installed && status.signedIn);

/** Another agent that's ready to take over a thread. */
export function otherReady(agents: AgentStatuses | null, agent: AgentId): AgentId | null {
  return agentIds(agents).find((id) => id !== agent && isReady(agents?.[id])) ?? null;
}

export const planName = (agents: AgentStatuses | null, agent: AgentId) =>
  agents?.[agent]?.plan ?? agentName(agent);

/** The windows still running, the most used first. Past its reset, a figure says nothing. */
export function liveWindows(windows: LimitWindow[] = [], now = Date.now()): LimitWindow[] {
  return windows
    .filter((w) => w.usedPercent !== null && (w.resetsAt === null || w.resetsAt > now))
    .sort((a, b) => (b.usedPercent ?? 0) - (a.usedPercent ?? 0));
}

/** The first list always holds the selected model, even one the agent no longer lists. */
export function splitModels(models: AgentModel[], selected: string | null) {
  const main = models.filter((m) => !m.more || m.id === selected);
  const more = models.filter((m) => m.more && m.id !== selected);
  if (selected && !main.some((m) => m.id === selected)) {
    main.push({ id: selected, label: selected, description: null, more: false });
  }
  return { main, more };
}
