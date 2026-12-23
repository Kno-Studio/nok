import { Button } from "@nok/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@nok/ui/components/tooltip";
import type { ReactNode } from "react";
import { Keys } from "@/shortcuts/Keys";
import type { ShortcutId } from "@/shortcuts/registry";

interface PaneToggleProps {
  id: ShortcutId;
  name: string;
  open: boolean;
  onToggle: () => void;
  className: string;
  children: ReactNode;
}

/** Pinned to a window corner above the panes, so it stays put while they slide. */
export function PaneToggle({ id, name, open, onToggle, className, children }: PaneToggleProps) {
  return (
    <div className={`app-no-drag absolute top-0 z-30 flex h-header items-center ${className}`}>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="quiet"
              size="icon-sm"
              aria-label={`${open ? "Close" : "Open"} ${name}`}
              onClick={onToggle}
            >
              {children}
            </Button>
          }
        />
        <TooltipContent side="bottom">
          {open ? "Close" : "Open"} {name} <Keys id={id} />
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
