import type { AgentId, AgentSession, AgentStatus, AgentStatuses, RpcResult } from "@nok/contracts";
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
        return {
          agents: await Promise.all(
            agents.map(async (a) => ({
              agent: a.id,
              ...((await a.summary?.().catch(() => none)) ?? none),
            })),
          ),
        };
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
