import { type AllowRule, alwaysAllowRule, type RememberScope } from "@nok/contracts";
import type { ApprovalRequest } from "../adapters/types.ts";
import { editsStayInRepos } from "./edits.ts";
import { commandOf, isAllowed } from "./rules.ts";

export const COMMAND_TOOL = "Bash";
const EDIT_TOOLS = new Set(["Edit", "MultiEdit", "Write", "NotebookEdit", "ApplyPatch"]);

/** What the user allowed for the rest of a session. Kept in memory only. */
export interface SessionAllows {
  commands: AllowRule[];
  edits: boolean;
  tools: Set<string>;
}

export const noAllows = (): SessionAllows => ({ commands: [], edits: false, tools: new Set() });

const field = (input: unknown, key: string): string | null => {
  const value = (input as Record<string, unknown> | null)?.[key];
  return typeof value === "string" && value ? value : null;
};

/** Every file an edit touches; Codex sends several at once. */
export function editPaths(input: unknown): string[] {
  const changes = (input as { changes?: unknown } | null)?.changes;
  if (Array.isArray(changes)) return changes.map((c) => field(c, "path") ?? "");
  return [field(input, "file_path") ?? field(input, "notebook_path") ?? ""];
}

/** The name a tool is remembered by, or null for one that has to ask every time. */
function toolKey({ toolName, input }: ApprovalRequest): string | null {
  if (toolName === "WebSearch") return toolName;
  if (toolName === "WebFetch") {
    const url = field(input, "url");
    return url && URL.canParse(url) ? `${toolName} ${new URL(url).host}` : null;
  }
  return toolName.startsWith("mcp__") && !toolName.startsWith("mcp__nok__") ? toolName : null;
}

/** How long an allow of this request could last. */
export async function rememberScopes(
  request: ApprovalRequest,
  repos: { path: string }[],
): Promise<RememberScope[]> {
  if (request.questions) return [];
  if (request.toolName === COMMAND_TOOL) {
    return commandOf(request.input)?.trim() ? ["session", "repo"] : [];
  }
  if (EDIT_TOOLS.has(request.toolName)) {
    return (await editsStayInRepos(editPaths(request.input), repos)) ? ["session"] : [];
  }
  return toolKey(request) ? ["session"] : [];
}

/** A command is remembered with its family, edits as a whole, and other tools by name. */
export function rememberForSession(allows: SessionAllows, request: ApprovalRequest): void {
  const command = request.toolName === COMMAND_TOOL ? commandOf(request.input)?.trim() : null;
  const key = toolKey(request);
  if (command) allows.commands.push({ tool: COMMAND_TOOL, command: alwaysAllowRule(command) });
  else if (EDIT_TOOLS.has(request.toolName)) allows.edits = true;
  else if (key) allows.tools.add(key);
}

export async function allowedInSession(
  allows: SessionAllows,
  request: ApprovalRequest,
  repos: { path: string }[],
): Promise<boolean> {
  if (request.questions) return false;
  if (request.toolName === COMMAND_TOOL) {
    const command = commandOf(request.input);
    return command !== null && isAllowed(allows.commands, COMMAND_TOOL, command);
  }
  if (EDIT_TOOLS.has(request.toolName)) {
    return allows.edits && editsStayInRepos(editPaths(request.input), repos);
  }
  const key = toolKey(request);
  return key !== null && allows.tools.has(key);
}
