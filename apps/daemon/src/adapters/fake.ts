import { AgentEvent } from "@nok/contracts";
import type { RunTurn } from "./types.ts";

/** Parses a recorded stream: one normalised event per line, blank lines ignored. */
export function parseRecording(jsonl: string): AgentEvent[] {
  return jsonl
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line, i) => {
      const result = AgentEvent.safeParse(JSON.parse(line));
      if (!result.success) throw new Error(`Recording line ${i + 1}: ${result.error.message}`);
      return result.data;
    });
}

/** An adapter that replays a recording, so tests never call a real agent or spend quota. */
export function createFakeAdapter(events: AgentEvent[]): RunTurn {
  return async function* replay() {
    for (const event of events) yield event;
  };
}
