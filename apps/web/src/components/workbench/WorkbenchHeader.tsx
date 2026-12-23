import { Button } from "@nok/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { ClosableTab, TabStrip } from "@nok/ui/components/tab-strip";
import { cn } from "cn";
import {
  Check,
  ChevronDown,
  FileDiff,
  Folder,
  GitGraph,
  GitPullRequest,
  Globe,
  Maximize2,
  Minimize2,
  Plus,
  SquareTerminal,
} from "lucide-react";
import { type TabSet, tabId } from "@/lib/workbench-tabs";
import { useAppearance } from "@/state/appearance";
import { useTerminals } from "@/state/terminals";
import { toggleExpanded, useUi } from "@/state/ui";
import {
  closeWorkbenchTab,
  keepFileTab,
  newTerminal,
  selectTab,
  showBrowser,
  showPulls,
  showTab,
} from "@/state/workbench";
import { tabInfo } from "./tab-info";

/** The tabs, a list of them, what can be added, and expand. The pane toggles float over its ends. */
export function WorkbenchHeader({
  set,
  scope,
  changes,
}: {
  set: TabSet;
  /** What the tabs belong to. Another one's are simply there, without sliding in. */
  scope: string;
  changes: number;
}) {
  const terminals = useTerminals();
  const expanded = useUi((s) => s.workbenchExpanded);
  const underToggle = useUi((s) => s.workbenchExpanded && !s.sidebarOpen);
  const flipped = useAppearance((a) => a.sidebarSide === "right");
  const tabs = set.tabs.map((tab) => ({ tab, id: tabId(tab), ...tabInfo(tab, terminals) }));
  return (
    <div
      className={cn(
        "app-drag flex h-header shrink-0 items-center gap-1",
        flipped || underToggle ? "pl-toggle-inset" : "pl-3",
        !flipped || underToggle ? "pr-toggle" : "pr-3",
      )}
    >
      <TabStrip key={scope} active={set.active} aria-label="Workbench tabs">
        {tabs.map(({ tab, id, ...info }) => (
          <ClosableTab
            key={id}
            value={id}
            {...info}
            badge={
              tab.kind === "changes" &&
              changes > 0 && <span className="font-mono text-xs text-fg-3">{changes}</span>
            }
            onClose={() => closeWorkbenchTab(tab)}
            onDoubleClick={() => keepFileTab(id)}
          />
        ))}
      </TabStrip>
      {tabs.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="quiet" size="icon-sm" aria-label="Open tabs">
                <ChevronDown className="size-4" strokeWidth={1.75} />
              </Button>
            }
          />
          <DropdownMenuContent align="end">
            {tabs.map(({ id, icon, label, title }) => (
              <DropdownMenuItem key={id} title={title} onClick={() => selectTab(id)}>
                {icon}
                <span className="max-w-60 truncate">{label}</span>
                {id === set.active && <Check className="ml-auto" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="quiet" size="icon-sm" aria-label="New tab">
              <Plus className="size-4" strokeWidth={1.75} />
            </Button>
          }
        />
        <DropdownMenuContent align="start" finalFocus={false}>
          <DropdownMenuItem onClick={() => void newTerminal()}>
            <SquareTerminal /> Terminal
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => showBrowser()}>
            <Globe /> Browser
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => showTab({ kind: "files" })}>
            <Folder /> Files
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => showTab({ kind: "changes" })}>
            <FileDiff /> Changes
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => showTab({ kind: "commits" })}>
            <GitGraph /> Commits
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => showPulls()}>
            <GitPullRequest /> Pull requests
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="quiet"
        size="icon-sm"
        aria-label={expanded ? "Shrink workbench" : "Expand workbench"}
        title={expanded ? "Shrink workbench" : "Expand workbench"}
        onClick={toggleExpanded}
        className="ml-auto"
      >
        {expanded ? (
          <Minimize2 className="size-4" strokeWidth={1.75} />
        ) : (
          <Maximize2 className="size-4" strokeWidth={1.75} />
        )}
      </Button>
    </div>
  );
}
