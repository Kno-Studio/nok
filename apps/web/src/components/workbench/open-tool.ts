import type { Tool } from "@/lib/layout";
import { newBrowserTab, newTerminal, showPulls, showTab } from "@/state/workbench";

/** Tools that can be opened on their own; a file is opened from somewhere else. */
export type OpenableTool = Exclude<Tool, "file">;
export const OPENABLE: OpenableTool[] = [
  "terminal",
  "browser",
  "files",
  "changes",
  "commits",
  "pulls",
];

export function openTool(tool: OpenableTool) {
  if (tool === "terminal") void newTerminal();
  else if (tool === "browser") newBrowserTab();
  else if (tool === "pulls") showPulls();
  else showTab({ kind: tool });
}
