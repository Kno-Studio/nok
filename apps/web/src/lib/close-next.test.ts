import { expect, it } from "vitest";
import { closeNext, type Showing } from "./close-next";

const showing = (patch: Partial<Showing> = {}): Showing => ({
  dialog: false,
  panes: [
    { id: "tools", tools: ["changes", "files"] },
    { id: "terminal", tools: ["terminal"] },
  ],
  expanded: null,
  focused: null,
  latest: "changes",
  thread: true,
  ...patch,
});

it("closes a dialog before what's behind it", () => {
  const focused = { id: "tools", tab: true };
  expect(closeNext(showing({ dialog: true, focused }))).toEqual({ kind: "dialog" });
});

it("closes the tab in the pane that has focus, then that pane", () => {
  const at = (tab: boolean) => closeNext(showing({ focused: { id: "terminal", tab } }));
  expect(at(true)).toEqual({ kind: "tab", pane: "terminal" });
  expect(at(false)).toEqual({ kind: "pane", pane: "terminal" });
});

it("hides the panes one by one from the chat: the one in front, the latest, then the rest", () => {
  expect(closeNext(showing({ expanded: "terminal" }))).toEqual({ kind: "pane", pane: "terminal" });
  expect(closeNext(showing())).toEqual({ kind: "pane", pane: "tools" });
  expect(closeNext(showing({ latest: undefined }))).toEqual({ kind: "pane", pane: "terminal" });
});

it("closes the chat once no pane is open, and the window last", () => {
  const focused = { id: "tools", tab: true };
  expect(closeNext(showing({ panes: [], focused }))).toEqual({ kind: "thread" });
  expect(closeNext(showing({ panes: [], thread: false }))).toEqual({ kind: "window" });
});
