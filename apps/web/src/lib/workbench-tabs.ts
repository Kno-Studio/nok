/** A file to show; `line` scrolls to and marks it. */
export interface FileTarget {
  repo: string;
  path: string;
  line?: number;
}

export type Tab =
  | { kind: "changes" }
  | { kind: "files" }
  | { kind: "commits" }
  | { kind: "pulls" }
  /** A preview gives its place to the next file; double-clicking the tab keeps it. */
  | ({ kind: "file"; preview: boolean } & FileTarget)
  /** `job` is an agent's background command, which can't be started again. */
  | { kind: "terminal"; terminalId: string; number: number; job: boolean }
  /** The page it was on, to bring back after a restart. */
  | { kind: "browser"; url: string | null; title?: string };

export interface TabSet {
  tabs: Tab[];
  active: string | null;
  /** Tabs that were active before, latest first: each pane shows its own latest. */
  recent?: string[];
}

export const DEFAULT_TABS: TabSet = {
  tabs: [{ kind: "changes" }, { kind: "files" }],
  active: "changes",
};

export function tabId(tab: Tab): string {
  if (tab.kind === "file") return `file:${tab.repo}/${tab.path}`;
  if (tab.kind === "terminal") return `terminal:${tab.terminalId}`;
  return tab.kind;
}

const find = (set: TabSet, id: string) => set.tabs.findIndex((t) => tabId(t) === id);

/** Shows a tab, adding it at the end when it isn't open. */
export function openTab(set: TabSet, tab: Tab): TabSet {
  const id = tabId(tab);
  return { ...set, tabs: find(set, id) < 0 ? [...set.tabs, tab] : set.tabs, active: id };
}

/** Shows the Browser tab, or only adds it when `behind`. A URL replaces the one it was on. */
export function openBrowser(set: TabSet, url: string | null, behind = false): TabSet {
  const at = find(set, "browser");
  const active = behind ? set.active : "browser";
  if (at < 0) return { ...set, tabs: [...set.tabs, { kind: "browser", url }], active };
  return url === null ? { ...set, active } : { ...movedPage(set, url), active };
}

/** Remembers where the Browser tab is. */
export function movedPage(set: TabSet, url: string, title?: string): TabSet {
  const at = find(set, "browser");
  const was = set.tabs[at];
  if (was?.kind !== "browser" || (was.url === url && was.title === title)) return set;
  return { ...set, tabs: set.tabs.with(at, { kind: "browser", url, title }) };
}

export function openFile(set: TabSet, { repo, path, line }: FileTarget): TabSet {
  const file: Tab = { kind: "file", preview: true, repo, path, line };
  const open = find(set, tabId(file));
  const at = open >= 0 ? open : set.tabs.findIndex((t) => t.kind === "file" && t.preview);
  if (at < 0) return openTab(set, file);
  const was = set.tabs[at];
  const preview = open < 0 || (was?.kind === "file" && was.preview);
  return { ...set, tabs: set.tabs.with(at, { ...file, preview }), active: tabId(file) };
}

export function keepFile(set: TabSet, id: string): TabSet {
  return {
    ...set,
    tabs: set.tabs.map((t) =>
      t.kind === "file" && tabId(t) === id ? { ...t, preview: false } : t,
    ),
  };
}

/** Notes the tab that was active before a change. */
export function remember(before: TabSet, after: TabSet): TabSet {
  const open = new Set(after.tabs.map(tabId));
  const ids = [before.active, ...(before.recent ?? [])].filter((id) => id !== null);
  const recent = [...new Set(ids)].filter((id) => id !== after.active && open.has(id));
  return { ...after, recent };
}

/** The tab a pane shows: the latest of those its tools have open. */
export function activeIn(set: TabSet, tools: Tab["kind"][]): Tab | undefined {
  const mine = set.tabs.filter((tab) => tools.includes(tab.kind));
  for (const id of [set.active, ...(set.recent ?? [])]) {
    const tab = mine.find((t) => tabId(t) === id);
    if (tab) return tab;
  }
  return mine[0];
}

/** Which kinds of tab share a pane with this one. */
export type Together = (kind: Tab["kind"]) => Tab["kind"][];

/**
 * Closing the active tab moves to the one that takes its place in its pane, or the pane's new last
 * one. Without any left there, it moves to the latest tab elsewhere.
 */
export function closeTab(set: TabSet, id: string, together?: Together): TabSet {
  const at = find(set, id);
  if (at < 0) return set;
  const tabs = set.tabs.toSpliced(at, 1);
  if (set.active !== id) return { ...set, tabs };
  const kind = set.tabs[at]?.kind;
  const mates = kind && together?.(kind);
  const near = (t: Tab) => !mates || mates.includes(t.kind);
  const next = tabs.slice(at).find(near) ?? tabs.findLast(near);
  const active = next ? tabId(next) : (set.recent?.find((r) => find(set, r) >= 0) ?? null);
  return { ...set, tabs, active };
}

export function addTerminal(set: TabSet, terminalId: string, job: boolean): TabSet {
  if (find(set, `terminal:${terminalId}`) >= 0) return set;
  const numbers = set.tabs.map((t) => (t.kind === "terminal" ? t.number : 0));
  const number = job ? 0 : Math.max(0, ...numbers) + 1;
  return { ...set, tabs: [...set.tabs, { kind: "terminal", terminalId, number, job }] };
}

/** Puts a new shell in the tab of one that's gone. */
export function replaceTerminal(set: TabSet, oldId: string, terminalId: string): TabSet {
  const id = `terminal:${oldId}`;
  return {
    ...set,
    tabs: set.tabs.map((t) =>
      tabId(t) === id && t.kind === "terminal" ? { ...t, terminalId } : t,
    ),
    active: set.active === id ? `terminal:${terminalId}` : set.active,
  };
}

/** Matches the tabs to what the daemon runs: new terminals join, and jobs that are gone leave. */
export function syncTerminals(
  set: TabSet,
  running: { terminalId: string; job: boolean }[],
  together?: Together,
): TabSet {
  const ids = new Set(running.map((t) => t.terminalId));
  const gone = set.tabs.filter((t) => t.kind === "terminal" && t.job && !ids.has(t.terminalId));
  const kept = gone.reduce((acc, t) => closeTab(acc, tabId(t), together), set);
  return running.reduce((acc, t) => addTerminal(acc, t.terminalId, t.job), kept);
}
