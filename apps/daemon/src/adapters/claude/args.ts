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
  addDirs?: string[];
  appendSystemPrompt?: string;
  mcpConfigPath?: string;
  /** The prompt arrives as a stream-json message, as it must when it carries images. */
  streamInput?: boolean;
}

/**
 * Arguments for one `claude -p` turn. The prompt goes in on stdin, never argv,
 * so a prompt that starts with "-" can't be read as a flag.
 */
export function buildClaudeArgs({
  resumeSessionId,
  branchAt,
  model,
  addDirs = [],
  appendSystemPrompt,
  mcpConfigPath,
  permission = "supervised",
  streamInput = false,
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
    ...(streamInput ? ["--input-format", "stream-json"] : []),
    "--permission-mode",
    CLAUDE_MODES[permission],
    ...permissions,
    ...addDirs.flatMap((dir) => ["--add-dir", dir]),
    ...(resumeSessionId ? ["--resume", resumeSessionId] : []),
    ...(resumeSessionId && branchAt ? ["--resume-session-at", branchAt, "--fork-session"] : []),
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
