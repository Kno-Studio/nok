import type { AgentId, AgentSession, AgentStatus, AgentStatuses, RpcResult } from "@nok/contracts";
import { createAcpAgent } from "../adapters/acp/agent.ts";
import { antigravity } from "../adapters/acp/profiles/antigravity.ts";
import { grok } from "../adapters/acp/profiles/grok.ts";
import { createClaudeAgent } from "../adapters/claude/agent.ts";
import { createCodexAgent } from "../adapters/codex/agent.ts";
import type { Agent, AgentSetup, RunTurn } from "../adapters/types.ts";

export interface AgentRegistry {
  adapters: Record<AgentId, RunTurn>;
  /** Install, sign-in and models for every agent, checked in parallel. */
  status: () => Promise<AgentStatuses>;
  history: {
    /** Every agent's own sessions, newest first. */
    sessions: () => Promise<AgentSession[]>;
    /** How much there is to pick up, for the agents that keep a history Nok can read. */
    summary: () => Promise<RpcResult<"history.summary">>;
  };
  /** Where each agent keeps the user's skills. */
  skillDirs: Record<AgentId, string>;
  /** Asks for the slow parts (model lists, releases) early, so the first check is quick. */
  warm: () => void;
  close: () => void;
}

export interface BuiltInOptions {
  mcp: AgentSetup["mcp"];
  /** A binary outside PATH, or a replay script in development. */
  commands?: Partial<Record<AgentId, string>>;
}

/** The agents Nok ships with, in the order to list them. */
export const builtInAgents = ({ mcp, commands = {} }: BuiltInOptions): Agent[] => [
  createClaudeAgent({ mcp, command: commands.claude }),
  createCodexAgent({ mcp, command: commands.codex }),
  createAcpAgent(antigravity, { mcp, command: commands.antigravity }),
  createAcpAgent(grok, { mcp, command: commands.grok }),
];

const unknown = (err: unknown): AgentStatus => ({
  installed: false,
  version: null,
  signedIn: false,
  message: err instanceof Error ? err.message : String(err),
  fix: null,
  update: null,
  models: [],
  plan: null,
  reportsLimits: false,
});

export function createAgentRegistry(agents: Agent[]): AgentRegistry {
  const byId = <T>(pick: (agent: Agent) => T | undefined): Record<AgentId, T> =>
    Object.fromEntries(
      agents.flatMap((agent) => {
        const value = pick(agent);
        return value === undefined ? [] : [[agent.id, value] as const];
      }),
    );

  const status = async (): Promise<AgentStatuses> =>
    Object.fromEntries(
      await Promise.all(agents.map(async (a) => [a.id, await a.status().catch(unknown)] as const)),
    );

  return {
    adapters: byId((a) => a.runTurn),
    status,
    // An agent that isn't installed has no history; the others still list.
    history: {
      async sessions() {
        const lists = await Promise.all(agents.map((a) => a.sessions?.().catch(() => []) ?? []));
        return lists.flat().sort((a, b) => b.updatedAt - a.updatedAt);
      },
      async summary() {
        const none = { sessions: 0, projects: 0 };
        const counts = agents.map(async ({ id, summary }) =>
          summary ? [{ agent: id, ...(await summary().catch(() => none)) }] : [],
        );
        return { agents: (await Promise.all(counts)).flat() };
      },
    },
    skillDirs: byId((a) => a.skillsDir),
    warm() {
      void status();
    },
    close() {
      for (const agent of agents) agent.close?.();
    },
  };
}
