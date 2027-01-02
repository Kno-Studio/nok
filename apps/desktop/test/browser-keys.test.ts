import { expect, it } from "vitest";
import { keyPress } from "../src/browser/keys.ts";

it("reads named keys, letters and shortcuts", () => {
  expect(keyPress("Enter", true)).toMatchObject({ key: "Enter", text: "\r", modifiers: 0 });
  expect(keyPress("esc", true)).toMatchObject({ key: "Escape", text: undefined });
  expect(keyPress("a", true)).toMatchObject({ key: "a", code: "KeyA", text: "a" });
  expect(keyPress("Shift+a", true)).toMatchObject({ key: "A", text: "A", modifiers: 8 });
  expect(keyPress("Control+K", false)).toMatchObject({ key: "K", modifiers: 2, text: undefined });
  expect(keyPress("+", true)).toMatchObject({ key: "+", text: "+" });
});

it("uses the system's own shortcut key", () => {
  expect(keyPress("Mod+a", true)).toMatchObject({ modifiers: 4, commands: ["selectAll"] });
  expect(keyPress("Mod+a", false)).toMatchObject({ modifiers: 2, commands: undefined });
});

it("leaves the clipboard alone", () => {
  for (const key of ["Meta+c", "Ctrl+V", "Mod+x"])
    expect(() => keyPress(key, true)).toThrow(/clipboard/);
});

it("refuses keys that don't exist", () => {
  expect(() => keyPress("Banana", true)).toThrow(/Banana/);
  expect(() => keyPress("Hyper+a", true)).toThrow(/Hyper/);
});
