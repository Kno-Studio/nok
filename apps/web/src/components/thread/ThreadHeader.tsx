import { Button } from "@nok/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@nok/ui/components/tooltip";
import { PanelLeft, PanelRight } from "lucide-react";
import { Keys } from "@/shortcuts/Keys";
import { ui, useUi } from "@/state/ui";

/** 44px: where you are, and the two pane toggles. Status lives above the composer. */
export function ThreadHeader({ place, title }: { place: string; title: string }) {
  const sidebarOpen = useUi((s) => s.sidebarOpen);
  const workbenchOpen = useUi((s) => s.workbenchOpen);
  return (
    <header className="flex h-header shrink-0 items-center gap-2 px-3">
      {!sidebarOpen && (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Open sidebar"
                onClick={() => ui.set({ sidebarOpen: true })}
              >
                <PanelLeft className="size-4" strokeWidth={1.75} />
              </Button>
            }
          />
          <TooltipContent side="bottom">
            Sidebar <Keys id="sidebar" />
          </TooltipContent>
        </Tooltip>
      )}
      <div className="flex min-w-0 flex-1 items-center gap-2 px-2 text-sm">
        <span className="shrink-0 text-fg-3">{place}</span>
        <span aria-hidden="true" className="text-fg-4">
          /
        </span>
        <span className="truncate font-semibold text-fg">{title}</span>
      </div>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={workbenchOpen ? "Close workbench" : "Open workbench"}
              aria-expanded={workbenchOpen}
              onClick={() => ui.set({ workbenchOpen: !workbenchOpen })}
            >
              <PanelRight className="size-4" strokeWidth={1.75} />
            </Button>
          }
        />
        <TooltipContent side="bottom">
          Workbench <Keys id="workbench" />
        </TooltipContent>
      </Tooltip>
    </header>
  );
}
