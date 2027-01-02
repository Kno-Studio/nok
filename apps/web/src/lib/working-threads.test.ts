import { emptyThreads, type ThreadState, type ThreadsState } from "@nok/client-runtime";
import type { Space } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { workingThreads } from "./working-threads";

const space = (id: string, profileId = "pr_personal"): Space => ({
  id,
  name: id,
  profileId,
  repos: [],
  checkChanges: false,
});

const state = (threads: Partial<ThreadState>[]): ThreadsState => ({
  ...emptyThreads,
  order: threads.map((t) => t.id as string),
  byId: Object.fromEntries(threads.map((t) => [t.id, t as ThreadState])),
});

const ids = (threads: Partial<ThreadState>[], spaces: Space[] | null) =>
  workingThreads(state(threads), spaces).map((w) => w.thread.id);

describe("workingThreads", () => {
  it("leaves out threads that aren't busy", () => {
    const threads: Partial<ThreadState>[] = [
      { id: "a", spaceId: "api", status: "idle" },
      { id: "b", spaceId: "api", status: "running" },
      { id: "c", spaceId: "api", status: "failed" },
      { id: "d", spaceId: "api", status: "paused" },
    ];
    expect(ids(threads, [space("api")])).toEqual(["b"]);
  });

  it("puts waiting threads first, then the longest running", () => {
    const threads: Partial<ThreadState>[] = [
      { id: "new", spaceId: "api", status: "running", turnStartedAt: 30 },
      { id: "old", spaceId: "api", status: "running", turnStartedAt: 10 },
      { id: "ask", spaceId: "api", status: "waiting", turnStartedAt: 40 },
    ];
    expect(ids(threads, [space("api")])).toEqual(["ask", "old", "new"]);
  });

  it("covers every profile, but not removed spaces", () => {
    const threads: Partial<ThreadState>[] = [
      { id: "home", spaceId: "api", status: "running", turnStartedAt: 1 },
      { id: "work", spaceId: "web", status: "running", turnStartedAt: 2 },
      { id: "gone", spaceId: "removed", status: "running", turnStartedAt: 3 },
      { id: "none", spaceId: null, status: "running", turnStartedAt: 4 },
    ];
    expect(ids(threads, [space("api"), space("web", "pr_work")])).toEqual(["home", "work"]);
    expect(ids(threads, null)).toEqual([]);
  });
});
