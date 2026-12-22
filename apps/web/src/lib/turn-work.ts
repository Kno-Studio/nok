import type { ToolCallView, TranscriptItem } from "@nok/client-runtime";

export interface TurnWork {
  steps: ToolCallView[];
  /** Null while it runs, and for turns from before this was saved. */
  workedMs: number | null;
  last: boolean;
}

/** Claude's Plan mode ends by proposing its plan through this tool. */
export function proposedPlan(call: ToolCallView): string | null {
  const plan = (call.input as { plan?: unknown } | null)?.plan;
  return call.name === "ExitPlanMode" && typeof plan === "string" ? plan : null;
}

/** What the agent did in each turn, keyed by the index of the message that started it. */
export function workByTurn(items: TranscriptItem[]): Map<number, TurnWork> {
  const turns = new Map<number, TurnWork>();
  let turn: TurnWork | undefined;
  items.forEach((item, index) => {
    if (item.kind === "user") {
      if (turn) turn.last = false;
      turn = { steps: [], workedMs: item.workedMs ?? null, last: true };
      turns.set(index, turn);
    } else if (item.kind === "tools") {
      turn?.steps.push(...item.calls.filter((call) => proposedPlan(call) === null));
    }
  });
  return turns;
}
