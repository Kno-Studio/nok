import { createdPulls, type ThreadState } from "@nok/client-runtime";
import type { PullRequest, PullState } from "@nok/contracts";

/** A thread may have pull requests when its agent opened one, or when it has its own branch. */
export const mayHavePulls = (thread: ThreadState) =>
  createdPulls(thread).length > 0 || (thread.mode === "worktree" && thread.repos.length > 0);

/** The thread's own pull requests: the ones it opened, and the ones from its branch. */
export function threadPulls(thread: ThreadState, pulls: PullRequest[]): PullRequest[] {
  const urls = new Set(createdPulls(thread));
  const branches = new Set(thread.mode === "worktree" ? thread.repos.map((r) => r.branch) : []);
  if (urls.size === 0 && branches.size === 0) return [];
  return pulls.filter((p) => urls.has(p.url) || branches.has(p.branch));
}

/** One state for several: what still needs doing comes first. */
export function overallState(pulls: PullRequest[]): PullState {
  const order: PullState[] = ["open", "draft", "merged", "closed"];
  return order.find((state) => pulls.some((p) => p.state === state)) ?? "closed";
}

export type StateFilter = "all" | "open" | "merged" | "closed";

export interface PullFilter {
  state: StateFilter;
  search: string;
}

export function filterPulls(pulls: PullRequest[], { state, search }: PullFilter): PullRequest[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return pulls
    .filter((p) => {
      const group = p.state === "draft" ? "open" : p.state;
      if (state !== "all" && state !== group) return false;
      const text = `${p.title} #${p.number} ${p.repo} ${p.branch} ${p.author}`.toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
