import { Toggle } from "@nok/ui/components/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@nok/ui/components/tooltip";
import { GitBranch } from "lucide-react";

const HINT_ON = "Works in a separate checkout on a new nok/ branch";
const HINT_OFF = "Off: edits your checkout, on its current branch";

interface WorktreeToggleProps {
  on: boolean;
  onChange?: (on: boolean) => void;
}

export function WorktreeToggle({ on, onChange }: WorktreeToggleProps) {
  if (!onChange) {
    if (!on) return null;
    return (
      <span title={HINT_ON} className="inline-flex h-row items-center gap-1 px-1 text-sm text-fg-3">
        <GitBranch className="size-3.5" strokeWidth={1.75} />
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
