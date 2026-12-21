import type { AgentId, AgentSession, AgentStatus, AgentStatuses, RpcResult } from "@nok/contracts";
import { detectClaude } from "../adapters/claude/detect.ts";
import { claudeHistorySummary, listClaudeSessions } from "../adapters/claude/history.ts";
import { cachedModels, listClaudeModels } from "../adapters/claude/models.ts";
import { createClaudeAdapter } from "../adapters/claude/run-turn.ts";
import { createAppServerPool } from "../adapters/codex/app-server.ts";
import { detectCodex, listCodexModels } from "../adapters/codex/detect.ts";
import { codexHistorySummary, listCodexSessions } from "../adapters/codex/history.ts";
import { createCodexAdapter } from "../adapters/codex/run-turn.ts";
import type { RunTurn } from "../adapters/types.ts";
import type { McpHost } from "../mcp/host.ts";

export interface AgentRegistry {
  adapters: Record<AgentId, RunTurn>;
  /** Install, sign-in and models for every agent, checked in parallel. */
  status: () => Promise<AgentStatuses>;
  history: {
    /** Every agent's own sessions, newest first. */
    sessions: () => Promise<AgentSession[]>;
    summary: () => Promise<RpcResult<"history.summary">>;
  };
  /** Starts the slow parts (model lists) early, so the first status check is quick. */
  warm: () => void;
  close: () => void;
}

export interface RegistryOptions {
  mcp: { host: McpHost; url: () => string };
  /** A binary outside PATH, or a replay script in development. */
  commands?: Partial<Record<AgentId, string>>;
}

const unknown = (err: unknown): AgentStatus => ({
  installed: false,
  version: null,
  signedIn: false,
  message: err instanceof Error ? err.message : String(err),
  fix: null,
  models: [],
  plan: null,
});

export function createAgentRegistry({ mcp, commands = {} }: RegistryOptions): AgentRegistry {
  const claudeModels = cachedModels(() => listClaudeModels({ command: commands.claude }));
  const pool = createAppServerPool({ command: commands.codex });
  const codexModels = cachedModels(() => listCodexModels(pool).catch(() => []));

  return {
    adapters: {
      claude: createClaudeAdapter({ command: commands.claude, mcp }),
      codex: createCodexAdapter({ pool, mcp }),
    },
    async status() {
      const [claude, codex] = await Promise.all([
        detectClaude(undefined, commands.claude, claudeModels).catch(unknown),
        detectCodex({ pool, command: commands.codex, listModels: codexModels }).catch(unknown),
      ]);
      return { claude, codex };
    },
    // An agent that isn't installed has no history; the other one still lists.
    history: {
      async sessions() {
        const lists = await Promise.all([
          listClaudeSessions().catch(() => []),
          listCodexSessions(pool).catch(() => []),
        ]);
        return lists.flat().sort((a, b) => b.updatedAt - a.updatedAt);
      },
      async summary() {
        const none = { sessions: 0, projects: 0 };
        const [claude, codex] = await Promise.all([
          claudeHistorySummary().catch(() => none),
          codexHistorySummary(pool).catch(() => none),
        ]);
        return {
          agents: [
            { agent: "claude", ...claude },
            { agent: "codex", ...codex },
          ],
        };
      },
    },
    warm() {
      void claudeModels();
    },
    close: () => pool.close(),
  };
}
