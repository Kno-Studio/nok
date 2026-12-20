import type { AgentId, AgentStatus, AgentStatuses } from "@nok/contracts";
import { detectClaude } from "../adapters/claude/detect.ts";
import { cachedModels, listClaudeModels } from "../adapters/claude/models.ts";
import { createClaudeAdapter } from "../adapters/claude/run-turn.ts";
import { createAppServerPool } from "../adapters/codex/app-server.ts";
import { detectCodex, listCodexModels } from "../adapters/codex/detect.ts";
import { createCodexAdapter } from "../adapters/codex/run-turn.ts";
import type { RunTurn } from "../adapters/types.ts";
import type { McpHost } from "../mcp/host.ts";

export interface AgentRegistry {
  adapters: Record<AgentId, RunTurn>;
  /** Install, sign-in and models for every agent, checked in parallel. */
  status: () => Promise<AgentStatuses>;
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
    warm() {
      void claudeModels();
    },
    close: () => pool.close(),
  };
}
