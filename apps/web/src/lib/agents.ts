import {
  AGENT_NAMES,
  type AgentId,
  type AgentStatus,
  type AgentStatuses,
  type LimitWindow,
} from "@nok/contracts";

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

/** The windows still running, the most used first. Past its reset, a figure says nothing. */
export function liveWindows(windows: LimitWindow[] = [], now = Date.now()): LimitWindow[] {
  return windows
    .filter((w) => w.usedPercent !== null && (w.resetsAt === null || w.resetsAt > now))
    .sort((a, b) => (b.usedPercent ?? 0) - (a.usedPercent ?? 0));
}
