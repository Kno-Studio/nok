import type { AgentEvent, PermissionMode } from "@nok/contracts";
import type { RepoRef } from "../mcp/types.ts";

export interface ApprovalRequest {
  toolName: string;
  input: unknown;
  toolCallId: string | null;
}

export interface ApprovalDecision {
  allow: boolean;
  message?: string;
}

export interface TurnInput {
  prompt: string;
  repos: RepoRef[];
  resumeSessionId?: string;
  model?: string;
  systemPrompt?: string;
  /** Defaults to supervised. Read again each turn, so a change applies from the next one. */
  permission?: PermissionMode;
  /** Extra environment for the agent's commands, such as the profile's git identity. */
  env?: Record<string, string>;
  signal?: AbortSignal;
  /**
   * Asks the user to approve an action. Must resolve (never reject); a missing handler means
   * the adapter denies anything that needs approval.
   */
  requestApproval?: (request: ApprovalRequest) => Promise<ApprovalDecision>;
}

export type RunTurn = (input: TurnInput) => AsyncIterable<AgentEvent>;
