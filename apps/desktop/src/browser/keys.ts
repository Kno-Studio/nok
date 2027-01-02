export interface KeyPress {
  key: string;
  code: string;
  windowsVirtualKeyCode: number;
  modifiers: number;
  text?: string;
  commands?: string[];
}

const NAMED: Record<string, [code: string, number: number, text?: string]> = {
  Enter: ["Enter", 13, "\r"],
  Tab: ["Tab", 9],
  Escape: ["Escape", 27],
  Backspace: ["Backspace", 8],
  Delete: ["Delete", 46],
  ArrowLeft: ["ArrowLeft", 37],
  ArrowUp: ["ArrowUp", 38],
  ArrowRight: ["ArrowRight", 39],
  ArrowDown: ["ArrowDown", 40],
  Home: ["Home", 36],
  End: ["End", 35],
  PageUp: ["PageUp", 33],
  PageDown: ["PageDown", 34],
  Space: ["Space", 32, " "],
};
const SHORT: Record<string, string> = {
  esc: "Escape",
  return: "Enter",
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
};
const MODIFIERS: Record<string, number> = {
  alt: 1,
  option: 1,
  control: 2,
  ctrl: 2,
  meta: 4,
  cmd: 4,
  command: 4,
  shift: 8,
};
const CLIPBOARD = new Set(["c", "x", "v"]);
/** On a Mac the system turns these into edits, which a key from a tool never reaches. */
const EDITS: Record<string, string> = { a: "selectAll", z: "undo" };

/** Reads a key such as "Enter", "a" or "Control+K". */
export function keyPress(name: string, mac: boolean): KeyPress {
  const parts = name === "+" ? ["+"] : name.split("+").map((p) => p.trim());
  const last = parts.pop() ?? "";
  let modifiers = 0;
  for (const part of parts) {
    const bit =
      MODIFIERS[part.toLowerCase()] ?? (/^(mod|cmdorctrl)$/i.test(part) ? (mac ? 4 : 2) : 0);
    if (!bit) throw new Error(`There's no key called ${name}.`);
    modifiers |= bit;
  }
  const wanted = SHORT[last.toLowerCase()] ?? last;
  const known = Object.keys(NAMED).find((k) => k.toLowerCase() === wanted.toLowerCase());
  const held = (modifiers & 7) !== 0;
  if (known) {
    const [code, number, text] = NAMED[known] as [string, number, string?];
    return {
      key: known === "Space" ? " " : known,
      code,
      windowsVirtualKeyCode: number,
      modifiers,
      text: held ? undefined : text,
    };
  }
  if ([...last].length !== 1) throw new Error(`There's no key called ${name}.`);
  const lower = last.toLowerCase();
  if (modifiers & 6 && CLIPBOARD.has(lower)) {
    throw new Error("That would use the user's clipboard. Use nok_browser_type for text.");
  }
  const key = modifiers & 8 ? last.toUpperCase() : last;
  const letter = /[a-z]/.test(lower);
  const edit = mac && modifiers === 4 ? EDITS[lower] : undefined;
  return {
    key,
    code: letter ? `Key${lower.toUpperCase()}` : /\d/.test(last) ? `Digit${last}` : "",
    windowsVirtualKeyCode: letter || /\d/.test(last) ? last.toUpperCase().charCodeAt(0) : 0,
    modifiers,
    text: held ? undefined : key,
    commands: edit ? [edit] : undefined,
  };
}
