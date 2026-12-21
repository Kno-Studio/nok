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

/** A command the agent left running in the background. */
export interface BackgroundJob {
  command: string;
  cwd: string;
  /** Only when the agent has a way to stop one job without ending the turn. */
  stop?: () => void;
}

export interface JobHandle {
  output: (data: string) => void;
  /** The exit code, or null when the agent doesn't say. Later calls do nothing. */
  exit: (exitCode: number | null) => void;
}

export interface TurnInput {
  prompt: string;
  /** Images sent with the prompt, as files on this computer. */
  images?: { path: string; mime: string }[];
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
  /** Shows a background job to the user. It may outlive the turn. */
  startJob?: (job: BackgroundJob) => JobHandle;
}

export type RunTurn = (input: TurnInput) => AsyncIterable<AgentEvent>;
