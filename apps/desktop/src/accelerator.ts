import { SHORTCUTS, type Shortcut, type ShortcutId } from "@nok/client-runtime";

const KEYS: Record<string, string> = {
  mod: "CmdOrCtrl",
  shift: "Shift",
  alt: "Alt",
  enter: "Enter",
  backspace: "Backspace",
  esc: "Escape",
};

/** Registry keys → an Electron accelerator, e.g. ["mod", "k"] → "CmdOrCtrl+K". */
export function toAccelerator(keys: string[]): string {
  return keys.map((k) => KEYS[k] ?? k.toUpperCase()).join("+");
}

export function menuShortcut(id: ShortcutId): Shortcut & { accelerator: string } {
  const s = SHORTCUTS.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown shortcut ${id}`);
  return { ...s, accelerator: toAccelerator(s.keys) };
}
