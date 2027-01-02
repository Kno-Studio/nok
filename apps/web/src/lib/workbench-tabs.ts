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
  | BrowserTab;

/** `url` is the page it was on, to bring back after a restart. The first one needs no id. */
export interface BrowserTab {
  kind: "browser";
  id?: string;
  url: string | null;
  title?: string;
}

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
  if (tab.kind === "browser" && tab.id) return `browser:${tab.id}`;
  return tab.kind;
}

const find = (set: TabSet, id: string) => set.tabs.findIndex((t) => tabId(t) === id);

/** Shows a tab, adding it at the end when it isn't open. */
export function openTab(set: TabSet, tab: Tab): TabSet {
  const id = tabId(tab);
  return { ...set, tabs: find(set, id) < 0 ? [...set.tabs, tab] : set.tabs, active: id };
}

export const browserTabs = (set: TabSet) => set.tabs.filter((t) => t.kind === "browser");

const originOf = (url: string | null) => (url && URL.canParse(url) ? new URL(url).origin : null);

/** The latest Browser tab to have been looked at. */
export function latestBrowser(set: TabSet): BrowserTab | undefined {
  const tab = activeIn(set, ["browser"]);
  return tab?.kind === "browser" ? tab : undefined;
}

/** The tab an address goes to: the one on that site, or an empty one. Undefined asks for a new one. */
export function tabForUrl(set: TabSet, url: string): BrowserTab | undefined {
  const latest = latestBrowser(set);
  const all = latest ? [latest, ...browserTabs(set)] : [];
  return all.find((t) => originOf(t.url) === originOf(url)) ?? all.find((t) => t.url === null);
}

/** The first Browser tab goes without an id, as the only one always did. */
export const newBrowserId = (set: TabSet): string | undefined =>
  browserTabs(set).some((t) => !t.id) ? crypto.randomUUID().slice(0, 8) : undefined;

/** Shows a Browser tab, or only adds it when `behind`. A URL replaces the one it was on. */
export function openBrowser(
  set: TabSet,
  { id, url = null, behind = false, after }: OpenBrowser = {},
): TabSet {
  const tab: BrowserTab = { kind: "browser", ...(id && { id }), url };
  const active = behind ? set.active : tabId(tab);
  if (find(set, tabId(tab)) >= 0) {
    return url === null ? { ...set, active } : { ...movedPage(set, id, url), active };
  }
  const at = after === undefined ? -1 : find(set, after);
  return { ...set, tabs: set.tabs.toSpliced(at < 0 ? set.tabs.length : at + 1, 0, tab), active };
}

export interface OpenBrowser {
  id?: string;
  url?: string | null;
  behind?: boolean;
  /** The tab whose page opened it. */
  after?: string;
}

/** Remembers where a Browser tab is. */
export function movedPage(
  set: TabSet,
  id: string | undefined,
  url: string,
  title?: string,
): TabSet {
  const at = set.tabs.findIndex((t) => t.kind === "browser" && t.id === id);
  const was = set.tabs[at];
  if (was?.kind !== "browser" || (was.url === url && was.title === title)) return set;
  return { ...set, tabs: set.tabs.with(at, { ...was, url, title }) };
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
export function closeTab(
  set: TabSet,
  id: string,
  together?: Together,
  /** Where to go instead, if it is open. */
  back?: string,
): TabSet {
  const at = find(set, id);
  if (at < 0) return set;
  const tabs = set.tabs.toSpliced(at, 1);
  if (set.active !== id) return { ...set, tabs };
  if (back && back !== id && find(set, back) >= 0) return { ...set, tabs, active: back };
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
