import type { AgentEvent } from "@nok/contracts";

/** A turn's input. Grows with later milestones (repos, memory, permission mode). */
export interface TurnInput {
  prompt: string;
  /** The provider's session id from the previous turn, to continue that conversation. */
  resumeSessionId?: string;
  /** Aborting ends the turn early; the adapter still finishes with a `done` event. */
  signal?: AbortSignal;
}

/** What every provider adapter exposes: a turn in, normalised events out, always ending in `done`. */
export type RunTurn = (input: TurnInput) => AsyncIterable<AgentEvent>;
