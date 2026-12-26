import { MicButton } from "@nok/ui/components/mic-button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@nok/ui/components/tooltip";
import { Keys } from "@/shortcuts/Keys";
import { type DictationPhase, useDictationLevel } from "@/state/dictation";

export function DictateButton({ phase, onClick }: { phase: DictationPhase; onClick: () => void }) {
  const level = useDictationLevel();
  return (
    <Tooltip>
      <TooltipTrigger render={<MicButton phase={phase} level={level} onClick={onClick} />} />
      <TooltipContent>
        {phase === "off" ? "Dictate" : "Stop"} <Keys id="dictate" />
      </TooltipContent>
    </Tooltip>
  );
}
