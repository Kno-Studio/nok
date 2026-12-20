import type { AgentSession, Space } from "@nok/contracts";
import { createStore, useStore } from "@/lib/store";

export type Theme = "system" | "light" | "dark";
export type View = "thread" | "setup" | "settings";
export type SettingsSection = "general" | "agents" | "shortcuts";

export interface ConfirmCopy {
  title: string;
  description: string;
  action: string;
}

export interface UiState {
  sidebarOpen: boolean;
  workbenchOpen: boolean;
  view: View;
  settingsSection: SettingsSection;
  paletteOpen: boolean;
  shortcutsOpen: boolean;
  spaceDialog: { open: false } | { open: true; space?: Space };
  removingSpace: Space | null;
  confirm: { copy: ConfirmCopy; run: () => void } | null;
  resume: AgentSession | null;
  theme: Theme;
  collapsed: Record<string, boolean>;
}

const THEME_KEY = "nok.theme";
const COLLAPSED_KEY = "nok.collapsedSpaces";
export const SETUP_KEY = "nok.setup";

function readJson<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}

export const ui = createStore<UiState>({
  sidebarOpen: true,
  workbenchOpen: false,
  view: localStorage.getItem(SETUP_KEY) ? "thread" : "setup",
  settingsSection: "general",
  paletteOpen: false,
  shortcutsOpen: false,
  spaceDialog: { open: false },
  removingSpace: null,
  confirm: null,
  resume: null,
  theme: (localStorage.getItem(THEME_KEY) as Theme | null) ?? "system",
  collapsed: readJson(COLLAPSED_KEY, {}),
});

export const useUi = <S>(select: (s: UiState) => S) => useStore(ui, select);

export function setTheme(theme: Theme) {
  localStorage.setItem(THEME_KEY, theme);
  ui.set({ theme });
}

export function toggleSpaceCollapsed(spaceId: string) {
  const collapsed = { ...ui.get().collapsed, [spaceId]: !ui.get().collapsed[spaceId] };
  localStorage.setItem(COLLAPSED_KEY, JSON.stringify(collapsed));
  ui.set({ collapsed });
}

export function finishSetup() {
  localStorage.setItem(SETUP_KEY, "done");
  ui.set({ view: "thread" });
}

export function openSettings(section: SettingsSection = "general") {
  ui.set({ view: "settings", settingsSection: section, paletteOpen: false });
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
