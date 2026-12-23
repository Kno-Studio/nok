import type { ThreadState, TranscriptItem } from "@nok/client-runtime";
import type { PullRequest, PullState } from "@nok/contracts";

const CREATES = /\bgh\s+pr\s+create\b/;
const PULL_URL = /https:\/\/[\w.-]+\/[\w.-]+\/[\w.-]+\/pull\/\d+/g;

const created = new WeakMap<TranscriptItem[], string[]>();

/** Links to the pull requests a thread's agent opened, from what `gh pr create` printed. */
export function createdPulls({ items }: Pick<ThreadState, "items">): string[] {
  const known = created.get(items);
  if (known) return known;
  const urls = items.flatMap((item) =>
    item.kind === "tools"
      ? item.calls.flatMap(({ input, result }) => {
          const command = (input as { command?: unknown } | null)?.command;
          if (typeof command !== "string" || !CREATES.test(command)) return [];
          return result && !result.isError ? (result.output.match(PULL_URL) ?? []) : [];
        })
      : [],
  );
  const unique = [...new Set(urls)];
  created.set(items, unique);
  return unique;
}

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
