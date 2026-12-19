import { MCP_SERVER_NAME, NOK_READ_TOOLS } from "../../mcp/host.ts";

export const APPROVE_TOOL = "approve";
export const APPROVE_TOOL_FQN = `mcp__${MCP_SERVER_NAME}__${APPROVE_TOOL}`;

export interface ClaudeTurnArgs {
  /** Claude's session id from the previous turn; continues that conversation. */
  resumeSessionId?: string;
  model?: string;
  /** Repos beside the working folder, each passed with --add-dir. */
  addDirs?: string[];
  /** Added to Claude's system prompt (Nok's memory). */
  appendSystemPrompt?: string;
  /**
   * The turn's --mcp-config file. With it, permission prompts go to Nok's approve tool and
   * Nok's read-only tools are pre-approved. Without it, anything that would ask is denied.
   */
  mcpConfigPath?: string;
}

/**
 * Arguments for one `claude -p` turn. The prompt goes in on stdin, never argv,
 * so a prompt that starts with "-" can't be read as a flag.
 */
export function buildClaudeArgs({
  resumeSessionId,
  model,
  addDirs = [],
  appendSystemPrompt,
  mcpConfigPath,
}: ClaudeTurnArgs = {}): string[] {
  const permissions = mcpConfigPath
    ? [
        "--mcp-config",
        mcpConfigPath,
        "--permission-prompts",
        "host",
        "--permission-prompt-tool",
        APPROVE_TOOL_FQN,
        "--allowedTools",
        NOK_READ_TOOLS.map((t) => `mcp__${MCP_SERVER_NAME}__${t}`).join(","),
      ]
    : ["--permission-prompts", "none"];
  return [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--permission-mode",
    "default",
    ...permissions,
    ...addDirs.flatMap((dir) => ["--add-dir", dir]),
    ...(resumeSessionId ? ["--resume", resumeSessionId] : []),
    ...(model ? ["--model", model] : []),
    ...(appendSystemPrompt ? ["--append-system-prompt", appendSystemPrompt] : []),
  ];
}

/**
 * Environment for a turn that waits on a person through an MCP tool. Without these, Claude
 * aborts a tool call after 5 idle minutes, and in -p runs may background it after 2 minutes
 * and lose the answer.
 */
export const APPROVAL_ENV = {
  CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT: "0",
  CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS: "0",
} as const;
