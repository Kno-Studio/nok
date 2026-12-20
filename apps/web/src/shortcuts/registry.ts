import type { Shortcut } from "@nok/client-runtime";

export { SHORTCUTS, type Shortcut, type ShortcutId, shortcut } from "@nok/client-runtime";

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
