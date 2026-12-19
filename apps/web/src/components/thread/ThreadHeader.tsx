import { PanelRight, Slash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { UsageMeter } from "./UsageMeter";

interface ThreadHeaderProps {
  spaceName: string;
  threadTitle: string;
  usage?: { plan: string; percentLeft: number };
  workbenchOpen: boolean;
  onToggleWorkbench: () => void;
}

export function ThreadHeader({
  spaceName,
  threadTitle,
  usage,
  workbenchOpen,
  onToggleWorkbench,
}: ThreadHeaderProps) {
  return (
    <header className="flex h-13 items-center justify-between gap-4 pr-3.5 pl-5.5">
      <div className="flex min-w-0 items-center gap-1.5 text-sm">
        <span className="truncate text-fg-muted">{spaceName}</span>
        <Slash aria-hidden="true" className="size-3.25 shrink-0 text-fg-faint" strokeWidth={1.75} />
        <span className="truncate font-medium">{threadTitle}</span>
      </div>
      <div className="flex items-center gap-3.5">
        {usage && <UsageMeter {...usage} />}
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={workbenchOpen ? "Close workbench" : "Open workbench"}
                aria-expanded={workbenchOpen}
                onClick={onToggleWorkbench}
              >
                <PanelRight className="size-4" strokeWidth={1.75} />
              </Button>
            }
          />
          <TooltipContent side="bottom">
            Workbench <Kbd>⌘J</Kbd>
          </TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
