import type { AgentSession, EditorId, Space } from "@nok/contracts";
import { type PaneWidths, SIDEBAR, WORKBENCH } from "@/lib/pane-layout";
import { createStore, readJson, useStore, writeJson } from "@/lib/store";

export type Theme = "system" | "light" | "dark";
export type View = "thread" | "setup";
export type SettingsSection =
  "general" | "appearance" | "profiles" | "permissions" | "agents" | "usage" | "shortcuts";

export interface ConfirmCopy {
  title: string;
  description: string;
  action: string;
}

export interface UiState {
  sidebarOpen: boolean;
  workbenchOpen: boolean;
  /** Takes the thread's place too. */
  workbenchExpanded: boolean;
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
  folderDialog: boolean;
  removingSpace: Space | null;
  /** The space whose folders Full access is asking about. */
  trusting: Space | null;
  confirm: { copy: ConfirmCopy; run: () => void } | null;
  resume: AgentSession | null;
  theme: Theme;
  collapsed: Record<string, boolean>;
  /** Bumped to move focus into the Files filter (⌘P). */
  findFile: number;
  /** Asks the terminal on screen to take focus; it answers by clearing this. */
  focusTerminal: boolean;
  editor: EditorId | null;
}

const THEME_KEY = "nok.theme";
const COLLAPSED_KEY = "nok.collapsedSpaces";
const PANE_KEYS = {
  sidebarOpen: "nok.sidebar",
  workbenchOpen: "nok.workbench",
  workbenchExpanded: "nok.workbenchExpanded",
};
const WIDTHS_KEY = "nok.paneWidths";
const EDITOR_KEY = "nok.editor";
export const SETUP_KEY = "nok.setup";

const DEFAULT_WIDTHS: PaneWidths = { sidebar: SIDEBAR.initial, workbench: WORKBENCH.initial };

export const ui = createStore<UiState>({
  sidebarOpen: readJson(PANE_KEYS.sidebarOpen, true),
  workbenchOpen: readJson(PANE_KEYS.workbenchOpen, false),
  workbenchExpanded: readJson(PANE_KEYS.workbenchExpanded, false),
  paneWidths: { ...DEFAULT_WIDTHS, ...readJson<Partial<PaneWidths>>(WIDTHS_KEY, {}) },
  view: localStorage.getItem(SETUP_KEY) ? "thread" : "setup",
  settingsOpen: false,
  settingsSection: "general",
  profileDraft: false,
  paletteOpen: false,
  shortcutsOpen: false,
  spaceDialog: { open: false },
  folderDialog: false,
  removingSpace: null,
  trusting: null,
  confirm: null,
  resume: null,
  theme: (localStorage.getItem(THEME_KEY) as Theme | null) ?? "system",
  collapsed: readJson(COLLAPSED_KEY, {}),
  findFile: 0,
  focusTerminal: false,
  editor: (localStorage.getItem(EDITOR_KEY) as EditorId | null) ?? null,
});

export const useUi = <S>(select: (s: UiState) => S) => useStore(ui, select);

export function setTheme(theme: Theme) {
  localStorage.setItem(THEME_KEY, theme);
  ui.set({ theme });
}

/** Shows, hides or expands panes, and remembers it. */
export function setPanes(patch: Partial<Pick<UiState, keyof typeof PANE_KEYS>>) {
  for (const [pane, on] of Object.entries(patch)) {
    writeJson(PANE_KEYS[pane as keyof typeof PANE_KEYS], on);
  }
  ui.set(patch);
}

export const toggleSidebar = () => setPanes({ sidebarOpen: !ui.get().sidebarOpen });

export const toggleExpanded = () => setPanes({ workbenchExpanded: !ui.get().workbenchExpanded });

/** Sets a pane's width, or puts back its default. */
export function setPaneWidth(pane: keyof PaneWidths, width = DEFAULT_WIDTHS[pane]) {
  const paneWidths = { ...ui.get().paneWidths, [pane]: width };
  writeJson(WIDTHS_KEY, paneWidths);
  ui.set({ paneWidths });
}

/** Brings the thread pane up, whatever was in front of it. */
export function showThread() {
  finishSetup();
  setPanes({ workbenchExpanded: false });
  ui.set({ settingsOpen: false });
}

/** An empty thread in the current space. */
export function showNewThread() {
  finishSetup();
  setPanes({ workbenchExpanded: false });
  ui.set({ settingsOpen: false, resume: null });
}

export function toggleSpaceCollapsed(spaceId: string) {
  const collapsed = { ...ui.get().collapsed, [spaceId]: !ui.get().collapsed[spaceId] };
  writeJson(COLLAPSED_KEY, collapsed);
  ui.set({ collapsed });
}

export function setEditor(editor: EditorId) {
  localStorage.setItem(EDITOR_KEY, editor);
  ui.set({ editor });
}

/** Leaving Setup in any way finishes it, so a reload doesn't bring it back. */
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

export const REWIND_COPY: ConfirmCopy = {
  title: "Rewind to before this message?",
  description:
    "It goes back in the message box. Everything after it leaves the thread, and files stay as they are.",
  action: "Rewind",
};

export const DELETE_COPY: ConfirmCopy = {
  title: "Delete this thread?",
  description:
    "Its transcript leaves Nok. Files it changed, commits and any worktree stay on disk.",
  action: "Delete thread",
};
