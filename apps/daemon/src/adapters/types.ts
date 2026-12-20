import type { AgentEvent } from "@nok/contracts";
import type { RepoRef } from "../mcp/types.ts";

/** An agent asking to do something that needs the user's OK. */
export interface ApprovalRequest {
  toolName: string;
  input: unknown;
  /** The tool call this is about, when the provider says. */
  toolCallId: string | null;
}

export interface ApprovalDecision {
  allow: boolean;
  /** Told to the agent on deny. */
  message?: string;
}

/** A turn's input. Grows with later milestones (repos, memory, permission mode). */
export interface TurnInput {
  prompt: string;
  /** The thread's repos. The first is the working folder; the rest are added alongside it. */
  repos: RepoRef[];
  /** The provider's session id from the previous turn, to continue that conversation. */
  resumeSessionId?: string;
  /** Model for this turn; `default` or unset uses the agent's own setting. */
  model?: string;
  /** Extra system prompt for the turn: Nok's memory snapshot, taken when the thread started. */
  systemPrompt?: string;
  /** Aborting ends the turn early; the adapter still finishes with a `done` event. */
  signal?: AbortSignal;
  /**
   * Asks the user to approve an action. Must resolve (never reject); a missing handler means
   * the adapter denies anything that needs approval.
   */
  requestApproval?: (request: ApprovalRequest) => Promise<ApprovalDecision>;
}

/** What every provider adapter exposes: a turn in, normalised events out, always ending in `done`. */
export type RunTurn = (input: TurnInput) => AsyncIterable<AgentEvent>;
