import { Button } from "@nok/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { ClosableTab, TabStrip } from "@nok/ui/components/tab-strip";
import { cn } from "cn";
import { Check, ChevronDown, Maximize2, Minimize2, Plus } from "lucide-react";
import { useCorners } from "@/components/shell/pane-corners";
import type { ToolPane } from "@/lib/layout";
import { TOOL_INFO } from "@/lib/tools";
import { type Tab, tabId } from "@/lib/workbench-tabs";
import { pressToDock } from "@/state/dock-drag";
import { setExpanded, useLayout } from "@/state/layout";
import { useTerminals } from "@/state/terminals";
import { closeWorkbenchTab, keepFileTab, selectTab } from "@/state/workbench";
import { OPENABLE, type OpenableTool, openTool } from "./open-tool";
import { PaneMenu } from "./PaneMenu";
import { tabInfo } from "./tab-info";

/**
 * The tabs, a list of them, what can be added, expand, and the handle that moves the pane. In a
 * top corner of the window, a pane toggle floats over its end.
 */
export function WorkbenchHeader({
  pane,
  tabs: open,
  active,
  scope,
  changes,
}: {
  pane: ToolPane;
  tabs: Tab[];
  active: Tab | undefined;
  /** What the tabs belong to. Another one's are simply there, without sliding in. */
  scope: string;
  changes: number;
}) {
  const terminals = useTerminals();
  const expanded = useLayout((s) => s.expanded === pane.id);
  const { top, start, end } = useCorners();
  const activeId = active ? tabId(active) : null;
  const here = OPENABLE.filter((tool) => pane.tools.includes(tool));
  const elsewhere = OPENABLE.filter((tool) => !pane.tools.includes(tool));
  const add = (tool: OpenableTool) => {
    const { icon: Icon, label } = TOOL_INFO[tool];
    return (
      <DropdownMenuItem key={tool} onClick={() => openTool(tool)}>
        <Icon /> {label}
      </DropdownMenuItem>
    );
  };
  const tabs = open.map((tab) => ({ tab, id: tabId(tab), ...tabInfo(tab, terminals) }));
  return (
    <div
      className={cn(
        "flex h-header shrink-0 items-center gap-1",
        top && "app-drag",
        start ? "pl-toggle-inset" : "pl-3",
        end ? "pr-toggle" : "pr-2",
      )}
    >
      <TabStrip key={scope} active={activeId} aria-label="Tabs">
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
            onPointerDown={(e) => pressToDock(e, { tool: tab.kind })}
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
                {id === activeId && <Check className="ml-auto" />}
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
          {here.map(add)}
          {here.length > 0 && elsewhere.length > 0 && <DropdownMenuSeparator />}
          {elsewhere.map(add)}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="quiet"
        size="icon-sm"
        aria-label={expanded ? "Shrink pane" : "Expand pane"}
        title={expanded ? "Shrink pane" : "Expand pane"}
        onClick={() => setExpanded(expanded ? null : pane.id)}
        className="ml-auto"
      >
        {expanded ? (
          <Minimize2 className="size-4" strokeWidth={1.75} />
        ) : (
          <Maximize2 className="size-4" strokeWidth={1.75} />
        )}
      </Button>
      <PaneMenu pane={pane} tool={active?.kind} />
    </div>
  );
}
