import type { SessionState } from "@nok/client-runtime";
import type { PullRequest, RepoPulls } from "@nok/contracts";
import { useEffect, useMemo } from "react";
import { mayHavePulls, type StateFilter } from "@/lib/pulls";
import { createStore, readJson, useStore, writeJson } from "@/lib/store";
import { getSession, useNok } from "./session";

/** The open space, every space of the profile, or one space by id. */
export type ProjectFilter = "current" | "all" | (string & {});

interface PullsState {
  /** By space; missing until first asked for. */
  repos: Record<string, RepoPulls[]>;
  loading: Record<string, boolean>;
  project: ProjectFilter;
  state: StateFilter;
  /** Only the open thread's. */
  threadOnly: boolean;
}

const KEY = "nok.pullFilters";

export const pulls = createStore<PullsState>({
  repos: {},
  loading: {},
  threadOnly: false,
  ...readJson<Pick<PullsState, "project" | "state">>(KEY, { project: "current", state: "all" }),
});

export const usePulls = <T>(select: (s: PullsState) => T) => useStore(pulls, select);

export function setPullFilter(filter: Partial<Pick<PullsState, "project" | "state">>) {
  pulls.set(filter);
  const { project, state } = pulls.get();
  writeJson(KEY, { project, state });
}

/** Asks for a space's pull requests. The daemon answers from memory for a minute, unless `fresh`. */
export async function loadPulls(spaceId: string, fresh = false): Promise<void> {
  const mark = (loading: boolean) =>
    pulls.set((s) => ({ loading: { ...s.loading, [spaceId]: loading } }));
  mark(true);
  try {
    const { repos } = await getSession().request("pulls.list", { spaceId, fresh });
    pulls.set((s) => ({ repos: { ...s.repos, [spaceId]: repos } }));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const failed = { path: spaceId, pulls: [], problem: { message, fix: null } };
    // What was there is still more useful than an error.
    pulls.set((s) => ({ repos: { [spaceId]: [failed], ...s.repos } }));
  } finally {
    mark(false);
  }
}

const NONE: RepoPulls[] = [];

export function useSpacePulls(spaceId: string | null): PullRequest[] {
  const repos = usePulls((s) => (spaceId ? s.repos[spaceId] : undefined)) ?? NONE;
  return useMemo(() => repos.flatMap((r) => r.pulls), [repos]);
}

/** Changes when a thread that may have pull requests starts or ends a turn. */
const linkedThreads = ({ threads }: SessionState) =>
  threads.order
    .flatMap((id) => {
      const thread = threads.byId[id];
      if (!thread?.spaceId || !mayHavePulls(thread)) return [];
      return [`${thread.spaceId}:${thread.status === "running" ? "" : thread.statusAt}`];
    })
    .join(" ");

/** Keeps the pull requests of threads that have any up to date. Mounted once. */
export function usePullFeed() {
  const connected = useNok((s) => s.status === "connected");
  const linked = useNok(linkedThreads);
  useEffect(() => {
    if (!connected || !linked) return;
    const spaceIds = [...new Set(linked.split(" ").map((entry) => entry.split(":")[0] ?? ""))];
    const load = (fresh: boolean) => {
      for (const id of spaceIds) void loadPulls(id, fresh);
    };
    load(true);
    const onFocus = () => load(false);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [connected, linked]);
}
