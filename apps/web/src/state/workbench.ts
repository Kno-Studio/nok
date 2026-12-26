import { activeSpace, desktopBridge } from "@nok/client-runtime";
import type { TerminalInfo } from "@nok/contracts";
import { toast } from "@nok/ui/components/sonner";
import { ancestors } from "@/lib/file-tree";
import { paneOf } from "@/lib/layout";
import { createStore, readJson, setRecent, useStore, writeJson } from "@/lib/store";
import {
  activeIn,
  addTerminal,
  closeTab,
  DEFAULT_TABS,
  type FileTarget,
  keepFile,
  movedPage,
  openBrowser,
  openFile,
  openTab,
  remember,
  replaceTerminal,
  syncTerminals,
  type Tab,
  type TabSet,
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

/** Names a scope, for its tabs and for its page in the desktop app's browser. */
export const scopeKey = ({ spaceId, threadId }: Scope) => threadId ?? `space:${spaceId}`;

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

/** Whether the open thread has no tab for any of these tools. */
export function nothingOpen(tools: Tab["kind"][]): boolean {
  const scope = currentScope();
  const set = (scope && workbench.get().tabs[scopeKey(scope)]) ?? DEFAULT_TABS;
  return !activeIn(set, tools);
}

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
  if (tab.kind === "browser") desktopBridge()?.browser.close(scopeKey(scope));
  change(scope, (set) => closeTab(set, tabId(tab), together));
}

/** Opens the Browser tab, on a page if one is given. */
export function showBrowser(url: string | null = null) {
  const scope = currentScope();
  if (!scope) return;
  if (url) void desktopBridge()?.browser.open(scopeKey(scope), url);
  reveal((set) => openBrowser(set, url));
}

/** An agent opened a page: bring it up when its thread is on screen, else leave its tab there. */
export function showAgentPage(scope: Scope, url: string) {
  if (currentScope()?.threadId === scope.threadId) reveal((set) => openBrowser(set, url));
  else change(scope, (set) => openBrowser(set, url, true));
}

export const keepPage = (key: string, url: string, title: string) =>
  changeKey(key, (set) => movedPage(set, url, title));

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
