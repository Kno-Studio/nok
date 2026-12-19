import type { AgentEvent } from "@nok/contracts";

/** A turn's input. Grows with the Claude adapter (repos, memory, permission mode). */
export interface TurnInput {
  prompt: string;
}

/** What every provider adapter exposes: a turn in, normalised events out. */
export type RunTurn = (input: TurnInput) => AsyncIterable<AgentEvent>;
