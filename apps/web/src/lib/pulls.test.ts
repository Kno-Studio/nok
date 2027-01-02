import { createdPulls, type ThreadState, type ToolCallView } from "@nok/client-runtime";
import type { PullRequest } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { filterPulls, overallState, threadPulls } from "./pulls";

const URL = "https://github.com/storefront/shop-api/pull/";

const pull = (number: number, over: Partial<PullRequest> = {}): PullRequest => ({
  url: `${URL}${number}`,
  repo: "storefront/shop-api",
  number,
  title: `Change ${number}`,
  state: "open",
  branch: `feat/${number}`,
  author: "sam",
  additions: 1,
  deletions: 0,
  updatedAt: number,
  checks: null,
  ...over,
});

const thread = (calls: Partial<ToolCallView>[], over: Partial<ThreadState> = {}) =>
  ({
    mode: "local",
    repos: [{ name: "shop-api", repoPath: "/dev", path: "/dev", branch: "main" }],
    items: [{ kind: "tools", id: "t", calls }],
    pulls: [],
    ...over,
  }) as ThreadState;

const ran = (command: string, output: string, isError = false) => ({
  input: { command },
  result: { output, isError, denied: false },
});

describe("a thread's pull requests", () => {
  it("finds the ones its agent opened, not ones it only looked at", () => {
    const t = thread([
      ran("git push && gh pr create --fill", `Creating…\n${URL}4\n`),
      ran("gh pr view 5", `${URL}5`),
      ran("gh pr create --fill", `already exists: ${URL}6`, true),
    ]);
    expect(createdPulls(t)).toEqual([`${URL}4`]);
    expect(threadPulls(t, [pull(4), pull(5), pull(6)]).map((p) => p.number)).toEqual([4]);
  });

  it("matches the branch only when the thread has its own", () => {
    const repos = [{ name: "shop-api", repoPath: "/dev", path: "/w", branch: "feat/7" }];
    const all = [pull(7), pull(8)];
    expect(threadPulls(thread([], { mode: "worktree", repos }), all)).toEqual([all[0]]);
    expect(threadPulls(thread([], { repos }), all)).toEqual([]);
  });

  it("sums up several as the one that needs doing", () => {
    expect(overallState([pull(1, { state: "merged" }), pull(2)])).toBe("open");
    expect(overallState([pull(1, { state: "closed" }), pull(2, { state: "merged" })])).toBe(
      "merged",
    );
  });
});

describe("filterPulls", () => {
  const all = [pull(1, { state: "merged" }), pull(2, { state: "draft" }), pull(3)];
  const numbers = (state: "all" | "open" | "merged", search = "") =>
    filterPulls(all, { state, search }).map((p) => p.number);

  it("filters by state, newest first, with drafts among the open", () => {
    expect(numbers("all")).toEqual([3, 2, 1]);
    expect(numbers("open")).toEqual([3, 2]);
    expect(numbers("merged")).toEqual([1]);
  });

  it("searches titles, numbers, branches and authors", () => {
    expect(numbers("all", "#2")).toEqual([2]);
    expect(numbers("all", "feat/3 SAM")).toEqual([3]);
    expect(numbers("all", "nothing")).toEqual([]);
  });
});
