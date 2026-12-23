import type { CommitRef, LogCommit } from "@nok/contracts";

/** A line through a row, or through the top or bottom half of it, between two lanes. */
export interface GraphLine {
  part: "through" | "in" | "out";
  from: number;
  to: number;
  color: number;
}

export interface GraphRow {
  commit: LogCommit;
  lane: number;
  color: number;
  lines: GraphLine[];
  /** Lanes that go on below the row. */
  below: { lane: number; color: number }[];
  lanes: number;
}

/** A line on its way down to the commit it's looking for. */
type Lane = { sha: string; color: number } | null;

/** Gives every commit a lane, and draws the lines from it to its parents. Newest first. */
export function layoutGraph(commits: LogCommit[], colors: number): GraphRow[] {
  const lanes: Lane[] = [];
  let last = -1;
  /** The next colour that no line beside it has, while there are enough. */
  const nextColor = () => {
    const used = new Set(lanes.map((l) => l?.color));
    const order = Array.from({ length: colors }, (_, i) => (last + 1 + i) % colors);
    last = order.find((c) => !used.has(c)) ?? order[0] ?? 0;
    return last;
  };
  const add = (lane: Lane) => {
    const free = lanes.indexOf(null);
    const at = free < 0 ? lanes.length : free;
    lanes[at] = lane;
    return at;
  };
  return commits.map((commit) => {
    const before = [...lanes];
    const waiting = before.flatMap((lane, i) => (lane?.sha === commit.sha ? [i] : []));
    const lane = waiting[0] ?? add({ sha: commit.sha, color: nextColor() });
    const color = lanes[lane]?.color ?? 0;
    for (const i of waiting) lanes[i] = null;

    const [first, ...merged] = commit.parents;
    lanes[lane] = first ? { sha: first, color } : null;
    const targets = merged.map((sha) => {
      const known = lanes.findIndex((l) => l?.sha === sha);
      return known < 0 ? add({ sha, color: nextColor() }) : known;
    });
    if (first) targets.unshift(lane);

    const lines: GraphLine[] = before.flatMap((l, i): GraphLine[] => {
      if (!l) return [];
      return l.sha === commit.sha
        ? [{ part: "in", from: i, to: lane, color: l.color }]
        : [{ part: "through", from: i, to: i, color: l.color }];
    });
    for (const to of targets) {
      lines.push({ part: "out", from: lane, to, color: lanes[to]?.color ?? color });
    }
    while (lanes.length > 0 && lanes.at(-1) === null) lanes.pop();
    return {
      commit,
      lane,
      color,
      lines,
      below: lanes.flatMap((l, i) => (l ? [{ lane: i, color: l.color }] : [])),
      lanes: Math.max(lane + 1, ...lines.flatMap((l) => [l.from + 1, l.to + 1])),
    };
  });
}

export interface RefLabel {
  name: string;
  kind: CommitRef["kind"];
  /** A branch that is at the same commit on the remote. */
  pushed: boolean;
}

/** One label for a branch and its copy on the remote when both are here. */
export function refLabels(refs: CommitRef[]): RefLabel[] {
  const remote = (name: string) =>
    refs.find((r) => r.kind === "remote" && r.name.slice(r.name.indexOf("/") + 1) === name);
  const paired = new Set(refs.filter((r) => r.kind === "branch").map((r) => remote(r.name)));
  return refs
    .filter((r) => !paired.has(r))
    .map((r) => ({ ...r, pushed: r.kind === "branch" && remote(r.name) !== undefined }));
}
