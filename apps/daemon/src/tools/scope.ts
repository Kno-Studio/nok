import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { PermissionMode } from "@nok/contracts";
import type { ApprovalDecision, ApprovalRequest } from "../adapters/types.ts";
import { type TextResult, text } from "../mcp/types.ts";

/** The thread a tool works for, and how it reaches the user. */
export interface ToolScope {
  threadId: string;
  spaceId: string;
  cwd: string;
  /** The folders the thread works in. */
  roots: string[];
  /** Read when it's needed, so a change of mode counts at once. */
  permission: () => PermissionMode;
  ask: (request: ApprovalRequest) => Promise<ApprovalDecision>;
  /** What the user already allowed in this thread. */
  granted: Set<string>;
}

export type RegisterTools = (server: McpServer) => void;

const refused = ({ message }: ApprovalDecision) =>
  new Error(message ?? "The user denied this action.");

/** Asks each time, except in Full access. Throws when the answer is no. */
export async function askUser(scope: ToolScope, toolName: string, input: unknown): Promise<void> {
  if (scope.permission() === "full_access") return;
  const decision = await scope.ask({ toolName, input, toolCallId: null });
  if (!decision.allow) throw refused(decision);
}

/** Asks the first time in a thread, then remembers. */
export async function askOnce(
  scope: ToolScope,
  grant: string,
  toolName: string,
  input: unknown,
): Promise<void> {
  if (scope.granted.has(grant)) return;
  await askUser(scope, toolName, input);
  if (scope.permission() !== "full_access") scope.granted.add(grant);
}

/** Plan mode looks but doesn't touch. */
export function notInPlanMode(scope: ToolScope): void {
  if (scope.permission() === "plan") {
    throw new Error("This thread is in Plan mode, which only looks. Put this step in the plan.");
  }
}

/** Gives the agent what went wrong as the tool's answer. */
export const answer =
  <A, R extends { [key: string]: unknown }>(run: (args: A) => Promise<R>) =>
  (args: A): Promise<R | TextResult> =>
    run(args).catch((err: unknown) => text(err instanceof Error ? err.message : String(err), true));
