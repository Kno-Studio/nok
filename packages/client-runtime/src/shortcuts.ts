export type ShortcutId =
  | "palette"
  | "settings"
  | "shortcuts"
  | "new-thread"
  | "open-folder"
  | "sidebar"
  | "workbench"
  | "terminal"
  | "find-file"
  | "close"
  | "switch-profile"
  | "dictate"
  | "stop"
  | "allow"
  | "deny"
  | "permissions";

export const SHORTCUT_GROUPS = ["General", "Thread", "Panes", "Profiles"] as const;

export interface Shortcut {
  id: ShortcutId;
  /** "mod" is ⌘ on macOS and Ctrl elsewhere. */
  keys: string[];
  label: string;
  group: (typeof SHORTCUT_GROUPS)[number];
}

/**
 * Every shortcut Nok has. ⌘K, the ⌘/ sheet, tooltips and the desktop menu read this list, so a
 * shortcut that isn't here doesn't exist, and one that's here must work.
 */
export const SHORTCUTS: Shortcut[] = [
  { id: "palette", keys: ["mod", "k"], label: "Command palette", group: "General" },
  { id: "open-folder", keys: ["mod", "o"], label: "Open folder", group: "General" },
  { id: "settings", keys: ["mod", ","], label: "Settings", group: "General" },
  { id: "shortcuts", keys: ["mod", "/"], label: "Keyboard shortcuts", group: "General" },
  { id: "new-thread", keys: ["mod", "n"], label: "New thread", group: "Thread" },
  { id: "dictate", keys: ["mod", "shift", "d"], label: "Dictate", group: "Thread" },
  { id: "stop", keys: ["esc"], label: "Stop the running turn", group: "Thread" },
  { id: "allow", keys: ["mod", "enter"], label: "Approve the request", group: "Thread" },
  { id: "deny", keys: ["mod", "backspace"], label: "Decline the request", group: "Thread" },
  { id: "permissions", keys: ["mod", "shift", "a"], label: "Pick permissions", group: "Thread" },
  { id: "sidebar", keys: ["mod", "b"], label: "Toggle sidebar", group: "Panes" },
  { id: "workbench", keys: ["mod", "l"], label: "Toggle work panes", group: "Panes" },
  { id: "terminal", keys: ["mod", "j"], label: "Toggle terminal", group: "Panes" },
  { id: "find-file", keys: ["mod", "p"], label: "Go to file", group: "Panes" },
  { id: "close", keys: ["mod", "w"], label: "Close tab, pane, thread, window", group: "Panes" },
  // "digit" is any of 1–9; the handler reads which one from the event. Not in the desktop menu.
  {
    id: "switch-profile",
    keys: ["mod", "alt", "digit"],
    label: "Switch to profile 1–9",
    group: "Profiles",
  },
];

export const shortcut = (id: ShortcutId) => SHORTCUTS.find((s) => s.id === id) as Shortcut;
