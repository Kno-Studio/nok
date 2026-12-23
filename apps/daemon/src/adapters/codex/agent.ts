import { homedir } from "node:os";
import { join } from "node:path";
import { cachedModels } from "../../agents/models.ts";
import { createReleaseCheck } from "../../agents/updates.ts";
import type { Agent, AgentSetup } from "../types.ts";
import { createAppServerPool } from "./app-server.ts";
import { detectCodex, listCodexModels } from "./detect.ts";
import { codexHistorySummary, listCodexSessions } from "./history.ts";
import { createCodexAdapter } from "./run-turn.ts";

export function createCodexAgent({ command, mcp }: AgentSetup): Agent {
  const pool = createAppServerPool({ command });
  const listModels = cachedModels(() => listCodexModels(pool).catch(() => []));
  const latest = createReleaseCheck({ url: "https://registry.npmjs.org/@openai/codex/latest" });
  return {
    id: "codex",
    runTurn: createCodexAdapter({ pool, mcp }),
    status: () => detectCodex({ pool, command, listModels, latest }),
    sessions: () => listCodexSessions(pool),
    summary: () => codexHistorySummary(pool),
    skillsDir: join(process.env.CODEX_HOME ?? join(homedir(), ".codex"), "skills"),
    close: () => pool.close(),
  };
}
