import { activeSpace, type BrowserTabNews, desktopBridge } from "@nok/client-runtime";
import type { TerminalInfo } from "@nok/contracts";
import { toast } from "@nok/ui/components/sonner";
import { ancestors } from "@/lib/file-tree";
import { paneOf } from "@/lib/layout";
import { createStore, readJson, setRecent, useStore, writeJson } from "@/lib/store";
import {
  activeIn,
  addTerminal,
  type BrowserTab,
  closeTab,
  DEFAULT_TABS,
  type FileTarget,
  keepFile,
  latestBrowser,
  movedPage,
  newBrowserId,
  openBrowser,
  openFile,
  openTab,
  remember,
  replaceTerminal,
  syncTerminals,
  type Tab,
  type TabSet,
  tabForUrl,
  tabId,
} from "@/lib/workbench-tabs";
import { getExpanded, getLayout, showPane, showTool, toggleWork } from "./layout";
import { pulls } from "./pulls";
import { getSession, useNok } from "./session";
import { addTerminalInfo, removeTerminalInfo } from "./terminals";
import { ui } from "./ui";

/** What the workbench belongs to: a thread, or a space before one starts. */
export interface Scope {
  spaceId: string;
  threadId: string | null;
}

interface WorkbenchState {
  /** Tabs by thread, or by space where no thread is open. */
  tabs: Record<string, TabSet>;
  /** Open folders in the file tree, by space. */
  folders: Record<string, string[]>;
}

const TABS_KEY = "nok.workbenchTabs";
const FOLDERS_KEY = "nok.openFolders";
/** A shell opens at this size, then fits itself to the pane. */
const SIZE = { cols: 100, rows: 30 };

const workbench = createStore<WorkbenchState>({
  tabs: readJson(TABS_KEY, {}),
  folders: readJson(FOLDERS_KEY, {}),
});

/** Names a scope, for its tabs. */
export const scopeKey = ({ spaceId, threadId }: Scope) => threadId ?? `space:${spaceId}`;

/** Names the page of a Browser tab in the desktop app. */
export const pageKey = (scope: Scope, id: string | undefined) =>
  id ? `${scopeKey(scope)}#${id}` : scopeKey(scope);

const fromPageKey = (key: string) => {
  const [scope = "", id] = key.split("#");
  return { scope, id, tab: tabId({ kind: "browser", id, url: null }) };
};

function currentScope(): Scope | null {
  const state = getSession().getState();
  const thread = state.activeThreadId ? state.threads.byId[state.activeThreadId] : undefined;
  const spaceId = thread?.spaceId ?? activeSpace(state)?.id;
  return spaceId ? { spaceId, threadId: thread?.id ?? null } : null;
}

const change = (scope: Scope, edit: (set: TabSet) => TabSet) => changeKey(scopeKey(scope), edit);

function changeKey(key: string, edit: (set: TabSet) => TabSet) {
  const before = workbench.get().tabs[key] ?? DEFAULT_TABS;
  const edited = edit(before);
  if (edited === before) return;
  const after = remember(before, edited);
  const tabs = setRecent(workbench.get().tabs, key, after);
  writeJson(TABS_KEY, tabs);
  workbench.set({ tabs });
}

function reveal(edit: (set: TabSet) => TabSet) {
  const scope = currentScope();
  if (!scope) return;
  change(scope, edit);
  const tab = activeTab(scope);
  if (tab) showTool(tab.kind);
  ui.set({ settingsOpen: false });
}

/** The tools that share a pane with one. */
const together = (kind: Tab["kind"]) => paneOf(getLayout(), kind)?.tools ?? [kind];

/** The tabs of the open thread. */
export function currentTabs(): TabSet {
  const scope = currentScope();
  return (scope && workbench.get().tabs[scopeKey(scope)]) ?? DEFAULT_TABS;
}

/** Whether the open thread has no tab for any of these tools. */
export const nothingOpen = (tools: Tab["kind"][]) => !activeIn(currentTabs(), tools);

const activeTab = (scope: Scope) => {
  const set = workbench.get().tabs[scopeKey(scope)] ?? DEFAULT_TABS;
  return set.tabs.find((t) => tabId(t) === set.active);
};

/** The tabs of the open thread, known from the first frame after a reload. */
export function useTabs(): TabSet {
  const key = useNok((s) => {
    const space = activeSpace(s);
    return s.activeThreadId ?? (space ? `space:${space.id}` : "");
  });
  return useStore(workbench, (s) => s.tabs[key]) ?? DEFAULT_TABS;
}

export const showTab = (tab: Tab) => reveal((set) => openTab(set, tab));

/** Opens Pull requests, for a whole project or only the open thread. */
export function showPulls({ threadOnly = false } = {}) {
  pulls.set({ threadOnly });
  showTab({ kind: "pulls" });
}

export function selectTab(id: string) {
  const scope = currentScope();
  if (!scope) return;
  change(scope, (set) => ({ ...set, active: id }));
  ui.set({ focusTerminal: activeTab(scope)?.kind === "terminal" });
}

export function closeWorkbenchTab(tab: Tab) {
  const scope = currentScope();
  if (!scope) return;
  if (tab.kind === "terminal") {
    const { terminalId } = tab;
    removeTerminalInfo(terminalId);
    getSession()
      .request("terminal.close", { terminalId })
      .catch(() => {});
  }
  if (tab.kind === "browser") closeBrowserTab(scope, tab);
  else change(scope, (set) => closeTab(set, tabId(tab), together));
}

export function closeBrowserTab(scope: Scope, tab: BrowserTab) {
  desktopBridge()?.browser.close(pageKey(scope, tab.id));
  change(scope, (set) => closeTab(set, tabId(tab), together));
}

export const tabsOf = (scope: Scope): TabSet =>
  workbench.get().tabs[scopeKey(scope)] ?? DEFAULT_TABS;

/** Opens the browser: the tab it was on, or the right one for an address. */
export function showBrowser(url: string | null = null) {
  const scope = currentScope();
  if (!scope) return;
  const set = tabsOf(scope);
  const tab = url === null ? latestBrowser(set) : tabForUrl(set, url);
  const id = tab ? tab.id : newBrowserId(set);
  if (url) void desktopBridge()?.browser.open(pageKey(scope, id), url);
  reveal((s) => openBrowser(s, { id, url }));
}

export const newBrowserTab = () => reveal((set) => openBrowser(set, { id: newBrowserId(set) }));

/** An agent went to a tab: bring it up when its thread is on screen, else leave its tab there. */
export function showAgentPage(scope: Scope, id: string | undefined, url: string | null) {
  if (currentScope()?.threadId === scope.threadId) reveal((set) => openBrowser(set, { id, url }));
  else change(scope, (set) => openBrowser(set, { id, url, behind: true }));
}

export function keepPage(key: string, url: string, title: string) {
  const { scope, id } = fromPageKey(key);
  changeKey(scope, (set) => movedPage(set, id, url, title));
}

/** Gives a window that a page opened its tab, in front only if that page was. */
export function addPopup({
  tab,
  opener,
  url,
  behind,
}: Extract<BrowserTabNews, { kind: "opened" }>) {
  const { scope, id } = fromPageKey(tab);
  const from = fromPageKey(opener).tab;
  const page = /^https?:/.test(url) ? url : null;
  changeKey(scope, (set) =>
    openBrowser(set, { id, url: page, after: from, behind: behind || set.active !== from }),
  );
}

/** Closes the tab of a page that closed itself, and goes back to the one that opened it. */
export function dropPopup(key: string, opener: string | undefined) {
  const { scope, tab } = fromPageKey(key);
  const back = opener === undefined ? undefined : fromPageKey(opener).tab;
  changeKey(scope, (set) => closeTab(set, tab, together, back));
}

export function toggleWorkbench() {
  const opened = toggleWork();
  const scope = currentScope();
  const terminal = scope !== null && activeTab(scope)?.kind === "terminal";
  const pane = paneOf(getLayout(), "terminal");
  ui.set({ focusTerminal: terminal && pane !== undefined && opened.includes(pane.id) });
}

export function showFile(file: FileTarget) {
  const spaceId = currentScope()?.spaceId;
  if (spaceId) {
    const folders = workbench.get().folders[spaceId] ?? [];
    setFolders(spaceId, [...new Set([...folders, ...ancestors(file.repo, file.path)])]);
  }
  reveal((set) => openFile(set, file));
}

export function keepFileTab(id: string) {
  const scope = currentScope();
  if (scope) change(scope, (set) => keepFile(set, id));
}

export function findFile() {
  showTab({ kind: "files" });
  ui.set({ findFile: ui.get().findFile + 1 });
}

const openShell = (scope: Scope) => getSession().request("terminal.open", { ...scope, ...SIZE });

export async function newTerminal() {
  const scope = currentScope();
  if (!scope) return;
  showTool("terminal");
  ui.set({ settingsOpen: false });
  const info = await openShell(scope).catch((e: Error) => {
    toast(e.message);
  });
  if (!info) return;
  const { terminalId } = info;
  change(scope, (set) => ({
    ...addTerminal(set, terminalId, false),
    active: `terminal:${terminalId}`,
  }));
  addTerminalInfo(info);
  ui.set({ focusTerminal: true });
}

/** Runs a command in one of the thread's shells and shows it. The agent hears how it went. */
export async function runInTerminal(threadId: string, command: string) {
  const info = await getSession()
    .request("terminal.exec", { threadId, command, ...SIZE })
    .catch((e: Error) => {
      toast(e.message);
    });
  if (!info) return;
  const { terminalId } = info;
  addTerminalInfo(info);
  const show = (set: TabSet) => ({
    ...addTerminal(set, terminalId, false),
    active: `terminal:${terminalId}`,
  });
  if (currentScope()?.threadId === threadId) reveal(show);
}

let starting = false;

/** Hides the terminal if it shows, else goes to the thread's newest one, or starts its first. */
export async function toggleTerminal() {
  const scope = currentScope();
  if (!scope || starting) return;
  const set = workbench.get().tabs[scopeKey(scope)] ?? DEFAULT_TABS;
  const pane = paneOf(getLayout(), "terminal");
  const shown = pane && activeIn(set, pane.tools);
  const expanded = getExpanded();
  const covered = expanded !== null && expanded !== pane?.id;
  if (pane?.open && !covered && shown?.kind === "terminal" && !ui.get().settingsOpen) {
    showPane(pane.id, false);
    return;
  }
  const tab = shown?.kind === "terminal" ? shown : set.tabs.findLast((t) => t.kind === "terminal");
  if (!tab) {
    starting = true;
    await newTerminal().finally(() => {
      starting = false;
    });
    return;
  }
  showTab(tab);
  ui.set({ focusTerminal: true });
}

const restarting = new Map<string, Promise<void>>();

/** Starts a new shell in the tab of one that ended with the daemon. */
export function restartTerminal(scope: Scope, terminalId: string): Promise<void> {
  const running = restarting.get(terminalId);
  if (running) return running;
  const start = openShell(scope)
    .then((info) => {
      change(scope, (set) => replaceTerminal(set, terminalId, info.terminalId));
      addTerminalInfo(info);
    })
    .finally(() => restarting.delete(terminalId));
  restarting.set(terminalId, start);
  return start;
}

/** Gives each of the thread's terminals a tab, such as a job its agent left running. */
export function syncTabs(scope: Scope, all: TerminalInfo[]) {
  const mine = all.filter((t) => t.spaceId === scope.spaceId && t.threadId === scope.threadId);
  change(scope, (set) =>
    syncTerminals(
      set,
      mine.map((t) => ({ terminalId: t.terminalId, job: t.job !== null })),
      together,
    ),
  );
}

export const useFolders = (spaceId: string) => useStore(workbench, (s) => s.folders[spaceId]);

export function setFolders(spaceId: string, open: string[]) {
  const folders = setRecent(workbench.get().folders, spaceId, open);
  writeJson(FOLDERS_KEY, folders);
  workbench.set({ folders });
}
