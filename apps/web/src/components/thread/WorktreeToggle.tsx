import { GitBranch } from "lucide-react";
import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const HINT_ON = "Works in a separate checkout on a new nok/ branch";
const HINT_OFF = "Off: edits your checkout, on its current branch";

interface WorktreeToggleProps {
  on: boolean;
  /** Unset once the thread has started: then it only shows when the thread uses a worktree. */
  onChange?: (on: boolean) => void;
}

/** Whether the thread works in a worktree of its own. Off (the default) edits your checkout. */
export function WorktreeToggle({ on, onChange }: WorktreeToggleProps) {
  if (!onChange) {
    if (!on) return null;
    return (
      <span
        title={HINT_ON}
        className="inline-flex h-7 items-center gap-1.5 text-note text-fg-muted"
      >
        <GitBranch className="size-3.25" strokeWidth={1.75} />
        Worktree
      </span>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Toggle size="chip" pressed={on} onPressedChange={onChange} aria-label="Worktree">
            <GitBranch strokeWidth={1.75} />
            Worktree
          </Toggle>
        }
      />
      <TooltipContent side="top">{on ? HINT_ON : HINT_OFF}</TooltipContent>
    </Tooltip>
  );
}
