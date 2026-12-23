import type { TerminalInfo } from "@nok/contracts";
import {
  Activity,
  FileDiff,
  FileText,
  Folder,
  GitGraph,
  GitPullRequest,
  Globe,
  SquareTerminal,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Tab } from "@/lib/workbench-tabs";

export interface TabInfo {
  icon: ReactNode;
  label: string;
  title?: string;
  preview?: boolean;
  ended?: boolean;
}

/** How a tab looks, in the strip and in the list of open tabs. */
export function tabInfo(tab: Tab, terminals: TerminalInfo[] | null): TabInfo {
  switch (tab.kind) {
    case "changes":
      return { icon: <FileDiff strokeWidth={1.75} />, label: "Changes" };
    case "files":
      return { icon: <Folder strokeWidth={1.75} />, label: "Files" };
    case "commits":
      return { icon: <GitGraph strokeWidth={1.75} />, label: "Commits" };
    case "pulls":
      return { icon: <GitPullRequest strokeWidth={1.75} />, label: "Pull requests" };
    case "file":
      return {
        icon: <FileText strokeWidth={1.75} />,
        label: tab.path.split("/").at(-1) ?? tab.path,
        title: `${tab.repo}/${tab.path}`,
        preview: tab.preview,
      };
    case "browser":
      return {
        icon: <Globe strokeWidth={1.75} />,
        label: tab.title || "Browser",
        title: tab.url ?? undefined,
      };
    case "terminal": {
      const info = terminals?.find((t) => t.terminalId === tab.terminalId);
      return tab.job
        ? {
            icon: <Activity strokeWidth={1.75} />,
            label: info?.title ?? "Background job",
            title: info?.title,
            ended: info?.exited,
          }
        : {
            icon: <SquareTerminal strokeWidth={1.75} />,
            label: `Terminal ${tab.number}`,
            ended: info?.exited,
          };
    }
  }
}
