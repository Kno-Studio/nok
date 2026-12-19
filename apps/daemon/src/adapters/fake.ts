import type { AgentEvent } from "@nok/contracts";
import type { RunTurn, TurnInput } from "./types.ts";

export interface FakeAdapter extends RunTurn {
  inputs: TurnInput[];
}

/**
 * An adapter that replays normalised events, for orchestrator and server tests.
 * With `waitForAbort`, it emits the events and then holds the turn open until aborted.
 */
export function createFakeAdapter(
  events: AgentEvent[],
  { waitForAbort = false }: { waitForAbort?: boolean } = {},
): FakeAdapter {
  const inputs: TurnInput[] = [];
  async function* replay(input: TurnInput): AsyncGenerator<AgentEvent> {
    inputs.push(input);
    for (const event of events) yield event;
    if (!waitForAbort) return;
    await new Promise<void>((resolve) => {
      if (input.signal?.aborted) resolve();
      input.signal?.addEventListener("abort", () => resolve(), { once: true });
    });
    yield { type: "done", reason: "interrupted" };
  }
  return Object.assign(replay, { inputs });
}
