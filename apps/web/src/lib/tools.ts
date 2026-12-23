import {
  FileDiff,
  FileText,
  Folder,
  GitGraph,
  GitPullRequest,
  Globe,
  type LucideIcon,
  SquareTerminal,
} from "lucide-react";
import { TOOLS, type Tool, type ToolPane } from "./layout";

export const TOOL_INFO: Record<Tool, { label: string; icon: LucideIcon }> = {
  changes: { label: "Changes", icon: FileDiff },
  files: { label: "Files", icon: Folder },
  file: { label: "Open files", icon: FileText },
  commits: { label: "Commits", icon: GitGraph },
  pulls: { label: "Pull requests", icon: GitPullRequest },
  terminal: { label: "Terminal", icon: SquareTerminal },
  browser: { label: "Browser", icon: Globe },
};

/** A pane by its only tool, or the workbench when it has several. */
export const paneName = ({ tools }: Pick<ToolPane, "tools">) => {
  const [only] = tools;
  return tools.length === 1 && only ? TOOL_INFO[only].label : "Workbench";
};

/** Tools in their usual order, whichever order they were docked in. */
export const inOrder = (tools: Tool[]) => TOOLS.filter((tool) => tools.includes(tool));
