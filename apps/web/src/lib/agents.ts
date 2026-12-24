import {
  type AgentId,
  type AgentModel,
  type AgentStatus,
  type AgentStatuses,
  agentApp,
  agentName,
  BUILT_IN_AGENTS,
  type Effort,
  type LimitWindow,
} from "@nok/contracts";

/** The daemon's list; until it answers, the built-in agents, to show as loading. */
export const agentIds = (agents: AgentStatuses | null): readonly AgentId[] =>
  agents ? Object.keys(agents) : BUILT_IN_AGENTS;

export const isReady = (status: AgentStatus | null | undefined) =>
  Boolean(status?.installed && status.signedIn);

/** What an agent's `fix` does. */
export const fixTitle = (id: AgentId, status: AgentStatus) =>
  `${status.installed ? "Sign in to" : "Install"} ${agentApp(id)}`;

/** How far along the agents are as a whole; null until the daemon answers. */
export function agentsStage(agents: AgentStatuses | null): "none" | "signed-out" | "ready" | null {
  if (!agents) return null;
  const all = Object.values(agents);
  if (all.some(isReady)) return "ready";
  return all.some((a) => a.installed) ? "signed-out" : "none";
}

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

const EFFORT_NAMES: Record<string, string> = { xhigh: "Extra high" };
export const effortName = (effort: Effort | null) =>
  effort ? (EFFORT_NAMES[effort] ?? effort[0]?.toUpperCase() + effort.slice(1)) : "Default";

/** The lever's stops. "Default" is one of them only when the agent doesn't say what it means. */
export function effortStops({ efforts = [], defaultEffort }: AgentModel, effort: Effort | null) {
  const known = defaultEffort !== undefined && efforts.includes(defaultEffort);
  const stops: (Effort | null)[] = known ? efforts : [null, ...efforts];
  const at = stops.indexOf(known ? (effort ?? defaultEffort) : effort);
  return { stops, at: Math.max(at, 0) };
}

/** "Claude · Sonnet · High", leaving out what the agent decides by itself. */
export function pickerLabel(
  agent: AgentId,
  model: string,
  current: AgentModel | undefined,
  effort: Effort | null,
): string {
  const { stops, at } = current ? effortStops(current, effort) : { stops: [], at: 0 };
  const level = current?.efforts?.length ? stops[at] : null;
  return [
    agentName(agent),
    model !== "default" && (current?.label ?? model),
    level && effortName(level),
  ]
    .filter(Boolean)
    .join(" · ");
}
