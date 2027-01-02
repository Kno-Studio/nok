import {
  FileDiff,
  FileSearch,
  FolderOpen,
  FolderPlus,
  Folders,
  Gauge,
  GitGraph,
  GitPullRequest,
  Globe,
  Keyboard,
  LayoutPanelLeft,
  type LucideIcon,
  MessageSquareText,
  Mic,
  Monitor,
  Moon,
  Palette,
  PanelLeft,
  PanelRight,
  Settings,
  ShieldCheck,
  SquarePen,
  SquareTerminal,
  Sun,
  UserPlus,
  UserRound,
} from "lucide-react";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { PRESETS } from "@/lib/layout-presets";
import type { ShortcutId } from "@/shortcuts/registry";
import { PALETTES, setAppearance, useAppearance } from "@/state/appearance";
import { canDictate, toggleDictation } from "@/state/dictation";
import { applyPreset, toggleSidebar, useLayout } from "@/state/layout";
import { openFolder } from "@/state/projects";
import { getSession, useNok } from "@/state/session";
import { openProjects, openSettings, setTheme, showThread, ui, useUi } from "@/state/ui";
import {
  findFile,
  showBrowser,
  showPulls,
  showTab,
  toggleTerminal,
  toggleWorkbench,
} from "@/state/workbench";

export interface PaletteCommand {
  id: string;
  group: "Commands" | "Themes" | "Profiles";
  label: string;
  icon: LucideIcon;
  /** Other words someone may type for it. */
  keywords?: string;
  keys?: ShortcutId;
  /** The choice in use now. */
  current?: boolean;
  run: () => void;
}

export function usePaletteCommands(): PaletteCommand[] {
  const commands = useCommands().map((command) => ({ ...command, group: "Commands" as const }));
  return [...commands, ...useThemes(), ...useProfiles()];
}

function useThemes(): PaletteCommand[] {
  const current = useAppearance((a) => a.palette);
  const mode = useUi((s) => s.theme);
  return [
    ...PALETTES.map(({ id, label }) => ({
      id: `theme-${id}`,
      group: "Themes" as const,
      label: `Theme: ${label}`,
      icon: Palette,
      keywords: "appearance colours colors",
      current: id === current,
      run: () => setAppearance({ palette: id }),
    })),
    {
      id: "mode-system",
      group: "Themes",
      label: "Match the system's light or dark mode",
      icon: Monitor,
      keywords: "theme appearance auto",
      current: mode === "system",
      run: () => setTheme("system"),
    },
  ];
}

function useProfiles(): PaletteCommand[] {
  const profiles = useNok((s) => s.profiles);
  if (!profiles || profiles.length < 2) return [];
  return profiles.map(({ id, name }) => ({
    id: `profile-${id}`,
    group: "Profiles",
    label: `Switch to ${name}`,
    icon: UserRound,
    keywords: "profile",
    run: () => {
      getSession().selectProfile(id);
      showThread();
    },
  }));
}

function useCommands(): Omit<PaletteCommand, "group">[] {
  const dark = useResolvedTheme() === "dark";
  const inThread = useNok((s) => s.activeThreadId !== null);
  const saved = useLayout((s) => s.saved);
  return [
    {
      id: "new-thread",
      label: "New thread",
      icon: SquarePen,
      keywords: "chat start",
      keys: "new-thread",
      run: () => {
        getSession().openThread(null);
        showThread();
      },
    },
    ...(canDictate()
      ? [
          {
            id: "dictate",
            label: "Dictate",
            icon: Mic,
            keywords: "voice speak speech microphone",
            keys: "dictate" as const,
            run: () => void toggleDictation(),
          },
        ]
      : []),
    { id: "find-file", label: "Go to file", icon: FileSearch, keys: "find-file", run: findFile },
    {
      id: "terminal",
      label: "Toggle terminal",
      icon: SquareTerminal,
      keywords: "shell console",
      keys: "terminal",
      run: () => void toggleTerminal(),
    },
    {
      id: "browser",
      label: "Open browser",
      icon: Globe,
      keywords: "web page preview localhost",
      run: () => showBrowser(),
    },
    ...(inThread
      ? [
          {
            id: "changes",
            label: "View changes",
            icon: FileDiff,
            keywords: "diff git review commit",
            run: () => showTab({ kind: "changes" }),
          },
        ]
      : []),
    {
      id: "commits",
      label: "Commits",
      icon: GitGraph,
      keywords: "git graph history log branches",
      run: () => showTab({ kind: "commits" }),
    },
    {
      id: "pulls",
      label: "Pull requests",
      icon: GitPullRequest,
      keywords: "pr github review merge",
      run: () => showPulls(),
    },
    {
      id: "sidebar",
      label: "Toggle sidebar",
      icon: PanelLeft,
      keywords: "projects threads left hide show",
      keys: "sidebar",
      run: toggleSidebar,
    },
    {
      id: "workbench",
      label: "Toggle work panes",
      icon: PanelRight,
      keywords: "workbench panel right hide show",
      keys: "workbench",
      run: toggleWorkbench,
    },
    {
      id: "theme",
      label: dark ? "Switch to light mode" : "Switch to dark mode",
      icon: dark ? Sun : Moon,
      keywords: "toggle theme dark light",
      run: () => setTheme(dark ? "light" : "dark"),
    },
    {
      id: "layouts",
      label: "Arrange panes",
      icon: LayoutPanelLeft,
      keywords: "layout preset dock move split window",
      run: () => openSettings("layout"),
    },
    ...[...saved, ...PRESETS].map((preset) => ({
      id: `layout-${preset.id}`,
      label: `Layout: ${preset.name}`,
      icon: LayoutPanelLeft,
      keywords: "arrange panes preset",
      run: () => applyPreset(preset),
    })),
    {
      id: "open-folder",
      label: "Open folder",
      icon: FolderOpen,
      keywords: "add new project repo",
      keys: "open-folder",
      run: () => void openFolder(),
    },
    {
      id: "projects",
      label: "Manage projects",
      icon: Folders,
      keywords: "spaces folders filter move remove profile list",
      run: openProjects,
    },
    {
      id: "new-space",
      label: "New space",
      icon: FolderPlus,
      keywords: "group combine repos folders",
      run: () => ui.set({ spaceDialog: { open: true } }),
    },
    {
      id: "new-profile",
      label: "New profile",
      icon: UserPlus,
      run: () => openSettings("profiles", { newProfile: true }),
    },
    {
      id: "usage",
      label: "Usage & details",
      icon: Gauge,
      keywords: "limit tokens plan quota",
      run: () => openSettings("usage"),
    },
    {
      id: "permissions",
      label: "Permissions",
      icon: ShieldCheck,
      keywords: "trust rules allow",
      run: () => openSettings("permissions"),
    },
    {
      id: "settings",
      label: "Settings",
      icon: Settings,
      keywords: "preferences options",
      keys: "settings",
      run: () => openSettings(),
    },
    {
      id: "shortcuts",
      label: "Keyboard shortcuts",
      icon: Keyboard,
      keywords: "keys help",
      keys: "shortcuts",
      run: () => ui.set({ shortcutsOpen: true }),
    },
    {
      id: "feedback",
      label: "Send feedback",
      icon: MessageSquareText,
      keywords: "bug report issue help github idea",
      run: () => ui.set({ feedbackOpen: true }),
    },
  ];
}
