import type { AgentSession, EditorId, Space } from "@nok/contracts";
import { type PaneWidths, SIDEBAR, WORKBENCH } from "@/lib/pane-layout";
import { createStore, useStore } from "@/lib/store";

export type Theme = "system" | "light" | "dark";
export type View = "thread" | "setup";
export type SettingsSection = "general" | "profiles" | "permissions" | "agents" | "shortcuts";
export type WorkbenchTab = "changes" | "terminal" | "files";

/** A file to show in the Files tab; `line` scrolls to and marks it. */
export interface FileTarget {
  repo: string;
  path: string;
  line?: number;
}

export interface ConfirmCopy {
  title: string;
  description: string;
  action: string;
}

export interface UiState {
  sidebarOpen: boolean;
  workbenchOpen: boolean;
  /** What was dragged; the shell fits it to the window. */
  paneWidths: PaneWidths;
  view: View;
  settingsOpen: boolean;
  settingsSection: SettingsSection;
  /** Opens Settings > Profiles with the new-profile form showing. */
  profileDraft: boolean;
  paletteOpen: boolean;
  shortcutsOpen: boolean;
  spaceDialog: { open: false } | { open: true; space?: Space };
  removingSpace: Space | null;
  confirm: { copy: ConfirmCopy; run: () => void } | null;
  resume: AgentSession | null;
  theme: Theme;
  collapsed: Record<string, boolean>;
  workbenchTab: WorkbenchTab;
  openFile: FileTarget | null;
  /** Bumped to move focus into the Files filter (⌘P). */
  findFile: number;
  /** Bumped to move focus into the terminal (⌘'). */
  focusTerminal: number;
  editor: EditorId | null;
}

const THEME_KEY = "nok.theme";
const COLLAPSED_KEY = "nok.collapsedSpaces";
const SIDEBAR_KEY = "nok.sidebar";
const WIDTHS_KEY = "nok.paneWidths";
const EDITOR_KEY = "nok.editor";
export const SETUP_KEY = "nok.setup";

const DEFAULT_WIDTHS: PaneWidths = { sidebar: SIDEBAR.initial, workbench: WORKBENCH.initial };

function readJson<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}

export const ui = createStore<UiState>({
  sidebarOpen: readJson(SIDEBAR_KEY, true),
  workbenchOpen: false,
  paneWidths: { ...DEFAULT_WIDTHS, ...readJson<Partial<PaneWidths>>(WIDTHS_KEY, {}) },
  view: localStorage.getItem(SETUP_KEY) ? "thread" : "setup",
  settingsOpen: false,
  settingsSection: "general",
  profileDraft: false,
  paletteOpen: false,
  shortcutsOpen: false,
  spaceDialog: { open: false },
  removingSpace: null,
  confirm: null,
  resume: null,
  theme: (localStorage.getItem(THEME_KEY) as Theme | null) ?? "system",
  collapsed: readJson(COLLAPSED_KEY, {}),
  workbenchTab: "changes",
  openFile: null,
  findFile: 0,
  focusTerminal: 0,
  editor: (localStorage.getItem(EDITOR_KEY) as EditorId | null) ?? null,
});

export const useUi = <S>(select: (s: UiState) => S) => useStore(ui, select);

export function setTheme(theme: Theme) {
  localStorage.setItem(THEME_KEY, theme);
  ui.set({ theme });
}

export function toggleSidebar() {
  const sidebarOpen = !ui.get().sidebarOpen;
  localStorage.setItem(SIDEBAR_KEY, JSON.stringify(sidebarOpen));
  ui.set({ sidebarOpen });
}

export function toggleWorkbench() {
  ui.set({ workbenchOpen: !ui.get().workbenchOpen });
}

/** Sets a pane's width, or puts back its default. */
export function setPaneWidth(pane: keyof PaneWidths, width = DEFAULT_WIDTHS[pane]) {
  const paneWidths = { ...ui.get().paneWidths, [pane]: width };
  localStorage.setItem(WIDTHS_KEY, JSON.stringify(paneWidths));
  ui.set({ paneWidths });
}

/** Brings the thread pane up, whatever was in front of it. */
export function showThread() {
  ui.set({ view: "thread", settingsOpen: false });
}

/** An empty thread in the current space. */
export function showNewThread() {
  ui.set({ view: "thread", settingsOpen: false, resume: null });
}

export function toggleSpaceCollapsed(spaceId: string) {
  const collapsed = { ...ui.get().collapsed, [spaceId]: !ui.get().collapsed[spaceId] };
  localStorage.setItem(COLLAPSED_KEY, JSON.stringify(collapsed));
  ui.set({ collapsed });
}

export function showWorkbench(workbenchTab: WorkbenchTab) {
  ui.set({
    workbenchOpen: true,
    settingsOpen: false,
    workbenchTab,
    focusTerminal: ui.get().focusTerminal + (workbenchTab === "terminal" ? 1 : 0),
  });
}

export function showFile(openFile: FileTarget) {
  ui.set({ workbenchOpen: true, workbenchTab: "files", openFile });
}

export function findFile() {
  ui.set({
    workbenchOpen: true,
    workbenchTab: "files",
    openFile: null,
    settingsOpen: false,
    findFile: ui.get().findFile + 1,
  });
}

export function setEditor(editor: EditorId) {
  localStorage.setItem(EDITOR_KEY, editor);
  ui.set({ editor });
}

export function finishSetup() {
  localStorage.setItem(SETUP_KEY, "done");
  ui.set({ view: "thread" });
}

export function openSettings(
  section: SettingsSection = "general",
  { newProfile = false }: { newProfile?: boolean } = {},
) {
  ui.set({
    settingsOpen: true,
    settingsSection: section,
    paletteOpen: false,
    profileDraft: newProfile,
  });
}

export function confirmThen(copy: ConfirmCopy, run: () => void) {
  ui.set({ confirm: { copy, run } });
}

export const DISCARD_COPY: ConfirmCopy = {
  title: "Discard this thread’s changes?",
  description:
    "Uncommitted changes in the thread’s worktree are thrown away. Commits stay, and your own checkout isn’t touched.",
  action: "Discard changes",
};

export const DELETE_COPY: ConfirmCopy = {
  title: "Delete this thread?",
  description:
    "Its transcript leaves Nok. Files it changed, commits and any worktree stay on disk.",
  action: "Delete thread",
};
