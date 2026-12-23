import type { LogCommit } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { layoutGraph as layout, refLabels } from "./commit-graph";

const layoutGraph = (commits: LogCommit[]) => layout(commits, 3);

const commit = (sha: string, ...parents: string[]): LogCommit => ({
  sha,
  parents,
  subject: sha,
  author: "Test",
  at: 0,
  head: false,
  refs: [],
});

describe("layoutGraph", () => {
  it("keeps a straight history in one lane", () => {
    const rows = layoutGraph([commit("c", "b"), commit("b", "a"), commit("a")]);
    expect(rows.map((r) => [r.lane, r.color, r.lanes])).toEqual([
      [0, 0, 1],
      [0, 0, 1],
      [0, 0, 1],
    ]);
    expect(rows[0]?.lines).toEqual([{ part: "out", from: 0, to: 0, color: 0 }]);
    expect(rows[2]?.lines).toEqual([{ part: "in", from: 0, to: 0, color: 0 }]);
    expect(rows[2]?.below).toEqual([]);
  });

  it("draws a merged branch beside the main line, back to where it started", () => {
    const rows = layoutGraph([
      commit("merge", "base", "feat"),
      commit("feat", "base"),
      commit("base"),
    ]);
    expect(rows.map((r) => r.lane)).toEqual([0, 1, 0]);
    expect(rows[0]?.lines).toEqual([
      { part: "out", from: 0, to: 0, color: 0 },
      { part: "out", from: 0, to: 1, color: 1 },
    ]);
    expect(rows[1]?.lines).toContainEqual({ part: "through", from: 0, to: 0, color: 0 });
    expect(rows[2]?.lines).toEqual([
      { part: "in", from: 0, to: 0, color: 0 },
      { part: "in", from: 1, to: 0, color: 1 },
    ]);
  });

  it("starts another branch in its own lane, and uses a free one again", () => {
    const rows = layoutGraph([
      commit("main2", "main1"),
      commit("side", "main1"),
      commit("main1", "root", "late"),
      commit("late", "root"),
      commit("root"),
    ]);
    expect(rows.map((r) => [r.lane, r.color])).toEqual([
      [0, 0],
      [1, 1],
      [0, 0],
      [1, 2],
      [0, 0],
    ]);
    expect(Math.max(...rows.map((r) => r.lanes))).toBe(2);
  });
});

describe("colours", () => {
  it("skips the ones that lines beside it already have", () => {
    const merges = ["a", "b", "c", "d"].flatMap((name, i, all) => [
      commit(name, all[i + 1] ?? "root", `${name}-side`),
      commit(`${name}-side`, all[i + 1] ?? "root"),
    ]);
    const rows = layoutGraph([...merges, commit("root")]);
    expect(rows.map((r) => r.color)).toEqual([0, 1, 0, 2, 0, 1, 0, 2, 0]);
  });
});

describe("refLabels", () => {
  it("joins a branch with its copy on the remote", () => {
    expect(
      refLabels([
        { kind: "branch", name: "feat/cart" },
        { kind: "remote", name: "origin/feat/cart" },
        { kind: "remote", name: "origin/main" },
        { kind: "tag", name: "v1" },
      ]),
    ).toEqual([
      { kind: "branch", name: "feat/cart", pushed: true },
      { kind: "remote", name: "origin/main", pushed: false },
      { kind: "tag", name: "v1", pushed: false },
    ]);
  });
});
