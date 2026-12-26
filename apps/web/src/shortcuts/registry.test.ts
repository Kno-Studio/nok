import { describe, expect, it } from "vitest";
import { keyLabels, matches, SHORTCUTS, shortcut } from "./registry";

const key = (k: string, mods: Partial<KeyboardEvent> = {}) =>
  ({
    key: k,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    ...mods,
  }) as KeyboardEvent;

describe("shortcuts", () => {
  it("have unique ids and key combinations", () => {
    expect(new Set(SHORTCUTS.map((s) => s.id)).size).toBe(SHORTCUTS.length);
    expect(new Set(SHORTCUTS.map((s) => s.keys.join("+"))).size).toBe(SHORTCUTS.length);
  });

  it("show platform keys", () => {
    expect(keyLabels(["mod", "k"], true)).toEqual(["⌘", "K"]);
    expect(keyLabels(["mod", "enter"], false)).toEqual(["Ctrl", "Enter"]);
  });

  it("match mod with ⌘ on macOS and Ctrl elsewhere", () => {
    const palette = shortcut("palette");
    expect(matches(palette, key("k", { metaKey: true }), true)).toBe(true);
    expect(matches(palette, key("K", { metaKey: true }), true)).toBe(true);
    expect(matches(palette, key("k", { ctrlKey: true }), true)).toBe(false);
    expect(matches(palette, key("k", { ctrlKey: true }), false)).toBe(true);
    expect(matches(palette, key("k", { metaKey: true, shiftKey: true }), true)).toBe(false);
  });

  it("toggle the sidebar, the work panes and the terminal", () => {
    const pressed = (k: string) =>
      SHORTCUTS.find((s) => matches(s, key(k, { metaKey: true }), true))?.id;
    expect(["b", "l", "j"].map(pressed)).toEqual(["sidebar", "workbench", "terminal"]);
  });

  it("match named keys", () => {
    expect(matches(shortcut("stop"), key("Escape"), true)).toBe(true);
    expect(matches(shortcut("allow"), key("Enter", { metaKey: true }), true)).toBe(true);
  });
});

describe("profile switching", () => {
  it("matches ⌘⌥1–9 by the physical key, since ⌥ changes e.key on macOS", () => {
    const s = shortcut("switch-profile");
    const press = (code: string, mods: Partial<KeyboardEvent>) =>
      ({ ...key("¡", mods), code }) as KeyboardEvent;
    expect(matches(s, press("Digit1", { metaKey: true, altKey: true }), true)).toBe(true);
    expect(matches(s, press("Digit9", { metaKey: true, altKey: true }), true)).toBe(true);
    expect(matches(s, press("Digit0", { metaKey: true, altKey: true }), true)).toBe(false);
    expect(matches(s, press("Digit1", { metaKey: true }), true)).toBe(false);
    expect(keyLabels(s.keys, true)).toEqual(["⌘", "⌥", "1–9"]);
  });
});
