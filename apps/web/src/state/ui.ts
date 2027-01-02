import type { AgentSession, EditorId, Space } from "@nok/contracts";
import { createStore, readJson, useStore, writeJson } from "@/lib/store";
import { setExpanded } from "./layout";

export type Theme = "system" | "light" | "dark";
export type View = "thread" | "welcome";
export type SettingsSection =
  | "general"
  | "appearance"
  | "layout"
  | "profiles"
  | "permissions"
  | "agents"
  | "usage"
  | "shortcuts";

export interface ConfirmCopy {
  title: string;
  description: string;
  action: string;
}

export interface UiState {
  view: View;
  settingsOpen: boolean;
  settingsSection: SettingsSection;
  /** Opens Settings > Profiles with the new-profile form showing. */
  profileDraft: boolean;
  paletteOpen: boolean;
  shortcutsOpen: boolean;
  feedbackOpen: boolean;
  spaceDialog: { open: false } | { open: true; space?: Space };
  folderDialog: boolean;
  /** The window that manages every project. */
  projectsOpen: boolean;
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
  /** Someone said "nok nok": the start screen answers with the logo. */
  knocked: boolean;
}

const THEME_KEY = "nok.theme";
const COLLAPSED_KEY = "nok.collapsedSpaces";
const EDITOR_KEY = "nok.editor";
export const WELCOME_KEY = "nok.setup";

export const ui = createStore<UiState>({
  view: localStorage.getItem(WELCOME_KEY) ? "thread" : "welcome",
  settingsOpen: false,
  settingsSection: "general",
  profileDraft: false,
  paletteOpen: false,
  shortcutsOpen: false,
  feedbackOpen: false,
  spaceDialog: { open: false },
  folderDialog: false,
  projectsOpen: false,
  removingSpace: null,
  trusting: null,
  confirm: null,
  resume: null,
  theme: (localStorage.getItem(THEME_KEY) as Theme | null) ?? "system",
  collapsed: readJson(COLLAPSED_KEY, {}),
  findFile: 0,
  focusTerminal: false,
  knocked: false,
  editor: (localStorage.getItem(EDITOR_KEY) as EditorId | null) ?? null,
});

export const useUi = <S>(select: (s: UiState) => S) => useStore(ui, select);

export function setTheme(theme: Theme) {
  localStorage.setItem(THEME_KEY, theme);
  ui.set({ theme });
}

/** Brings the thread pane up, whatever was in front of it. */
export function showThread() {
  finishWelcome();
  setExpanded(null);
  ui.set({ settingsOpen: false });
}

/** An empty thread in the current space. */
export function showNewThread() {
  finishWelcome();
  setExpanded(null);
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

/** Leaving the welcome in any way finishes it, so a reload doesn't bring it back. */
export function finishWelcome() {
  localStorage.setItem(WELCOME_KEY, "done");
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

export const openProjects = () =>
  ui.set({ projectsOpen: true, settingsOpen: false, paletteOpen: false });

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
    "Its messages and images are erased from Nok. Files it changed, commits and any worktree stay on disk.",
  action: "Delete thread",
};
