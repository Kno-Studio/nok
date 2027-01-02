import type { Tool } from "./layout";

interface OpenPane {
  id: string;
  tools: Tool[];
}

export interface Showing {
  dialog: boolean;
  /** The open work panes. */
  panes: OpenPane[];
  /** The one covering the others. */
  expanded: string | null;
  /** The pane that has focus, and whether it shows a tab. */
  focused: { id: string; tab: boolean } | null;
  /** The kind of the latest tab. */
  latest: Tool | undefined;
  thread: boolean;
}

export type Closing =
  { kind: "dialog" | "thread" | "window" } | { kind: "tab" | "pane"; pane: string };

/** What ⌘W closes: the nearest thing first, the window last. */
export function closeNext(now: Showing): Closing {
  const { panes, expanded, focused, latest } = now;
  if (now.dialog) return { kind: "dialog" };
  if (focused && panes.some((p) => p.id === focused.id)) {
    return { kind: focused.tab ? "tab" : "pane", pane: focused.id };
  }
  const pane =
    panes.find((p) => p.id === expanded) ??
    panes.find((p) => latest && p.tools.includes(latest)) ??
    panes.at(-1);
  if (pane) return { kind: "pane", pane: pane.id };
  return { kind: now.thread ? "thread" : "window" };
}
