import { Toggle } from "@nok/ui/components/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@nok/ui/components/tooltip";

const HINT_ON = "Reads and plans only. You approve the plan before it changes anything";
const HINT_OFF = "Off: starts on the work right away";

export function PlanToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Toggle size="chip" pressed={on} onPressedChange={onChange} aria-label="Plan first">
            Plan
          </Toggle>
        }
      />
      <TooltipContent side="top">{on ? HINT_ON : HINT_OFF}</TooltipContent>
    </Tooltip>
  );
}
