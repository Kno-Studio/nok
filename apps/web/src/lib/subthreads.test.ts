import { emptyThreads, type ThreadState, type ThreadsState } from "@nok/client-runtime";
import { describe, expect, it } from "vitest";
import { listedSubthreads } from "./subthreads";
import { splitSubthreads } from "./turn-work";

const parent = { id: "main", toolCallId: "call_1", canStop: true };
const main = { id: "main", parent: null, status: "idle" } as ThreadState;
const done = { id: "done", parent, status: "idle" } as ThreadState;
const busy = {
  id: "busy",
  parent: { ...parent, toolCallId: "call_2" },
  status: "running",
} as ThreadState;

const threads: ThreadsState = {
  ...emptyThreads,
  order: ["busy", "done", "main"],
  byId: { main, done, busy },
};

describe("listedSubthreads", () => {
  it("lists all of them, oldest first, while one of the family is open", () => {
    expect(listedSubthreads(threads, main, "main")).toEqual([done, busy]);
    expect(listedSubthreads(threads, main, "done")).toEqual([done, busy]);
  });

  it("lists only the busy ones otherwise", () => {
    expect(listedSubthreads(threads, main, "other")).toEqual([busy]);
  });
});

describe("splitSubthreads", () => {
  it("takes the calls that started one out of the turn's steps", () => {
    const step = (id: string) => ({ id, name: "Agent", input: {}, parentToolUseId: null });
    const work = { steps: [step("call_1"), step("other")], workedMs: null, last: true };
    const split = splitSubthreads(work, [done, busy]);
    expect(split.work?.steps.map((s) => s.id)).toEqual(["other"]);
    expect(split.started).toEqual([done]);
  });
});
