import { emptyThreads, type ThreadsState } from "@nok/client-runtime";
import { describe, expect, it } from "vitest";
import { changeText, threadChanges } from "./thread-changes";

type Status = "running" | "waiting" | "idle" | "failed";

function state(seq: number, statuses: Record<string, Status>): ThreadsState {
  const byId = Object.fromEntries(
    Object.entries(statuses).map(([id, status]) => [id, { id, title: `Fix ${id}`, status }]),
  );
  return { ...emptyThreads, seq, order: Object.keys(statuses), byId } as unknown as ThreadsState;
}

describe("threadChanges", () => {
  it("reports nothing for the first snapshot", () => {
    expect(threadChanges(null, state(3, { a: "waiting" }))).toEqual([]);
    expect(threadChanges(state(0, { a: "running" }), state(3, { a: "waiting" }))).toEqual([]);
  });

  it("reports approval, failure and a finished run", () => {
    const before = state(1, { a: "running", b: "running", c: "running", d: "idle" });
    const now = state(2, { a: "waiting", b: "failed", c: "idle", d: "idle" });
    expect(threadChanges(before, now).map(changeText)).toEqual([
      "Fix a needs approval",
      "Fix b failed",
      "Fix c finished",
    ]);
  });

  it("doesn't count going idle from anything but running", () => {
    expect(threadChanges(state(1, { a: "waiting" }), state(2, { a: "idle" }))).toEqual([]);
  });
});
