export type ShortcutId =
  | "palette"
  | "settings"
  | "shortcuts"
  | "new-thread"
  | "sidebar"
  | "workbench"
  | "terminal"
  | "find-file"
  | "stop"
  | "allow"
  | "deny";

export interface Shortcut {
  id: ShortcutId;
  /** "mod" is ⌘ on macOS and Ctrl elsewhere. */
  keys: string[];
  label: string;
  group: "General" | "Thread" | "Panes";
}

/**
 * Every shortcut Nok has. ⌘K, the ⌘/ sheet and tooltips read this list, so a shortcut that
 * isn't here doesn't exist, and one that's here must work.
 */
export const SHORTCUTS: Shortcut[] = [
  { id: "palette", keys: ["mod", "k"], label: "Command palette", group: "General" },
  { id: "settings", keys: ["mod", ","], label: "Settings", group: "General" },
  { id: "shortcuts", keys: ["mod", "/"], label: "Keyboard shortcuts", group: "General" },
  { id: "new-thread", keys: ["mod", "n"], label: "New thread", group: "Thread" },
  { id: "stop", keys: ["esc"], label: "Stop the running turn", group: "Thread" },
  { id: "allow", keys: ["mod", "enter"], label: "Allow the approval", group: "Thread" },
  { id: "deny", keys: ["mod", "backspace"], label: "Deny the approval", group: "Thread" },
  { id: "sidebar", keys: ["mod", "b"], label: "Toggle sidebar", group: "Panes" },
  { id: "workbench", keys: ["mod", "j"], label: "Toggle workbench", group: "Panes" },
  { id: "terminal", keys: ["mod", "'"], label: "Terminal", group: "Panes" },
  { id: "find-file", keys: ["mod", "p"], label: "Go to file", group: "Panes" },
];

export const shortcut = (id: ShortcutId) => SHORTCUTS.find((s) => s.id === id) as Shortcut;

const isMac = () =>
  typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform ?? "");

const SYMBOLS: Record<string, [mac: string, other: string]> = {
  mod: ["⌘", "Ctrl"],
  shift: ["⇧", "Shift"],
  alt: ["⌥", "Alt"],
  enter: ["↵", "Enter"],
  backspace: ["⌫", "Backspace"],
  esc: ["Esc", "Esc"],
};

/** Display form of each key, e.g. ["⌘", "K"]. */
export function keyLabels(keys: string[], mac = isMac()): string[] {
  return keys.map((k) => SYMBOLS[k]?.[mac ? 0 : 1] ?? k.toUpperCase());
}

const EVENT_KEYS: Record<string, string> = {
  enter: "Enter",
  backspace: "Backspace",
  esc: "Escape",
};

export function matches(s: Shortcut, e: KeyboardEvent, mac = isMac()): boolean {
  const wantsMod = s.keys.includes("mod");
  const mod = mac ? e.metaKey : e.ctrlKey;
  if (wantsMod !== mod || e.altKey !== s.keys.includes("alt")) return false;
  if (e.shiftKey !== s.keys.includes("shift")) return false;
  const key = s.keys.at(-1) ?? "";
  return (EVENT_KEYS[key] ?? key) === (key.length === 1 ? e.key.toLowerCase() : e.key);
}
