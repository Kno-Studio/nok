import type { AgentModel, Effort } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@nok/ui/components/popover";
import { Slider } from "@nok/ui/components/slider";
import { Brain, ChevronDown } from "lucide-react";
import { useState } from "react";
import { effortName, effortStops } from "@/lib/agents";

interface EffortChipProps {
  model: AgentModel;
  effort: Effort | null;
  onChange: (effort: Effort | null) => void;
}

/** How hard the model thinks: a lever from fast to thorough. */
export function EffortChip({ model, effort, onChange }: EffortChipProps) {
  const { stops, at } = effortStops(model, effort);
  const [moving, setMoving] = useState<number | null>(null);
  const shown = moving === null ? effort : (stops[moving] ?? null);

  return (
    <Popover onOpenChange={() => setMoving(null)}>
      <PopoverTrigger render={<Button variant="quiet" size="chip" />} aria-label="Thinking effort">
        <Brain className="size-3.5" strokeWidth={1.75} />
        {effortName(effort)}
        <ChevronDown aria-hidden="true" className="size-3 text-fg-4" strokeWidth={2} />
      </PopoverTrigger>
      <PopoverContent side="top" align="start" sideOffset={6} className="w-64 gap-0 px-3 py-2">
        <div className="flex items-center justify-between">
          <PopoverTitle>Thinking effort</PopoverTitle>
          <span className="text-sm text-fg">{effortName(shown)}</span>
        </div>
        <Slider
          label="Thinking effort"
          stops={stops.map(effortName)}
          value={moving ?? at}
          onChange={setMoving}
          onCommit={(value) => onChange(stops[value] ?? null)}
        />
        <div className="flex justify-between text-xs text-fg-3">
          <span>{stops[0] ? "Faster" : "Default"}</span>
          <span>Smarter</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}
