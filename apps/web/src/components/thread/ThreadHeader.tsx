import { PanelRight, Slash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useElapsed } from "@/hooks/useElapsed";
import { UsageMeter } from "./UsageMeter";

interface ThreadHeaderProps {
  spaceName: string;
  threadTitle: string;
  usage?: { plan: string; percentLeft: number };
  /** Set while a turn runs: shows "Claude is working · 1m 12s". */
  workingSince?: number | null;
  /** The turn is paused on an approval. */
  waiting?: boolean;
  /** Short shas of the thread's latest commit: "Committed a1b2c3d". */
  committed?: string[] | null;
  workbenchOpen: boolean;
  onToggleWorkbench: () => void;
}

export function ThreadHeader({
  spaceName,
  threadTitle,
  usage,
  workingSince = null,
  waiting = false,
  committed = null,
  workbenchOpen,
  onToggleWorkbench,
}: ThreadHeaderProps) {
  const elapsed = useElapsed(workingSince);
  return (
    <header className="flex h-13 items-center justify-between gap-4 pr-3.5 pl-5.5">
      <div className="flex min-w-0 items-center gap-1.5 text-sm">
        <span className="truncate text-fg-muted">{spaceName}</span>
        <Slash aria-hidden="true" className="size-3.25 shrink-0 text-fg-faint" strokeWidth={1.75} />
        <span className="truncate font-medium">{threadTitle}</span>
      </div>
      <div className="flex items-center gap-3.5">
        {elapsed && (
          <span role="status" className="inline-flex items-center gap-1.5 text-xs text-fg-muted">
            {waiting ? (
              <span aria-hidden="true" className="size-2 rounded-full border-[1.5px] border-ink" />
            ) : (
              <span aria-hidden="true" className="size-1.5 rounded-full bg-ink" />
            )}
            {waiting ? (
              <span className="font-medium text-ink">Needs your approval</span>
            ) : (
              "Claude is working"
            )}{" "}
            · <span className="font-mono">{elapsed}</span>
          </span>
        )}
        {!elapsed && committed && committed.length > 0 && (
          <span className="text-xs text-fg-muted">
            Committed <span className="font-mono text-fg-2">{committed.join(", ")}</span>
          </span>
        )}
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
