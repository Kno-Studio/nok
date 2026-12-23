import { homedir } from "node:os";
import { join } from "node:path";
import { cachedModels } from "../../agents/models.ts";
import { createReleaseCheck } from "../../agents/updates.ts";
import type { Agent, AgentSetup } from "../types.ts";
import { detectClaude } from "./detect.ts";
import { claudeHistorySummary, listClaudeSessions } from "./history.ts";
import { listClaudeModels } from "./models.ts";
import { createClaudeAdapter } from "./run-turn.ts";

export function createClaudeAgent({ command, mcp }: AgentSetup): Agent {
  const models = cachedModels(() => listClaudeModels({ command }));
  const latest = createReleaseCheck({
    url: "https://registry.npmjs.org/@anthropic-ai/claude-code/latest",
  });
  return {
    id: "claude",
    runTurn: createClaudeAdapter({ command, mcp }),
    status: () => detectClaude(undefined, command, models, latest),
    sessions: () => listClaudeSessions(),
    summary: () => claudeHistorySummary(),
    skillsDir: join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "skills"),
  };
}
