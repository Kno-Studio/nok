import type { PermissionMode } from "@nok/contracts";
import { MCP_SERVER_NAME } from "../../mcp/host.ts";
import { NOK_TOOLS } from "../../tools/names.ts";

export const APPROVE_TOOL = "approve";
export const APPROVE_TOOL_FQN = `mcp__${MCP_SERVER_NAME}__${APPROVE_TOOL}`;

export const CLAUDE_MODES: Record<PermissionMode, string> = {
  plan: "plan",
  supervised: "default",
  auto_edit: "acceptEdits",
  auto: "auto",
  full_access: "bypassPermissions",
};

export interface ClaudeTurnArgs {
  permission?: PermissionMode;
  resumeSessionId?: string;
  branchAt?: string;
  model?: string;
  effort?: string;
  addDirs?: string[];
  appendSystemPrompt?: string;
  mcpConfigPath?: string;
}

/**
 * Arguments for `claude -p`. Messages go in on stdin, which stays open: that keeps Claude, and
 * the commands it left running, there for the next one.
 */
export function buildClaudeArgs({
  resumeSessionId,
  branchAt,
  model,
  effort,
  addDirs = [],
  appendSystemPrompt,
  mcpConfigPath,
  permission = "supervised",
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
        NOK_TOOLS.map((t) => `mcp__${MCP_SERVER_NAME}__${t}`).join(","),
      ]
    : ["--permission-prompts", "none"];
  return [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--input-format",
    "stream-json",
    "--permission-mode",
    CLAUDE_MODES[permission],
    ...permissions,
    ...addDirs.flatMap((dir) => ["--add-dir", dir]),
    ...(resumeSessionId ? ["--resume", resumeSessionId] : []),
    ...(resumeSessionId && branchAt ? ["--resume-session-at", branchAt, "--fork-session"] : []),
    ...(model ? ["--model", model] : []),
    ...(effort ? ["--effort", effort] : []),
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
