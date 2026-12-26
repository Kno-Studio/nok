import { SHORTCUTS, type Shortcut } from "@nok/client-runtime";
import { canDictate } from "@/state/dictation";

export {
  SHORTCUT_GROUPS,
  SHORTCUTS,
  type Shortcut,
  type ShortcutId,
  shortcut,
} from "@nok/client-runtime";

/** 0 for ⌘⌥1, 8 for ⌘⌥9. */
export const digitIndex = (e: KeyboardEvent) => Number(e.code.replace("Digit", "")) - 1;

const isMac = () =>
  typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform ?? "");

const SYMBOLS: Record<string, [mac: string, other: string]> = {
  mod: ["⌘", "Ctrl"],
  shift: ["⇧", "Shift"],
  alt: ["⌥", "Alt"],
  enter: ["↵", "Enter"],
  backspace: ["⌫", "Backspace"],
  esc: ["Esc", "Esc"],
  digit: ["1–9", "1–9"],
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
  // With ⌥ held, macOS changes e.key (⌥1 is "¡"), so digits go by the physical key.
  if (key === "digit") return /^Digit[1-9]$/.test(e.code);
  return (EVENT_KEYS[key] ?? key) === (key.length === 1 ? e.key.toLowerCase() : e.key);
}

/** The ones that work here: only the Mac app can dictate. */
export const shortcutsIn = (group: Shortcut["group"]) =>
  SHORTCUTS.filter((s) => s.group === group && (s.id !== "dictate" || canDictate()));
