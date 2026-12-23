import type { Effort } from "@nok/contracts";
import { Slider } from "@nok/ui/components/slider";
import { useState } from "react";
import { effortName } from "@/lib/agents";

interface EffortSliderProps {
  stops: (Effort | null)[];
  at: number;
  onChange: (effort: Effort | null) => void;
}

/** How hard the model thinks: a lever from fast to thorough. */
export function EffortSlider({ stops, at, onChange }: EffortSliderProps) {
  const [moving, setMoving] = useState<number | null>(null);
  const value = moving ?? at;
  return (
    <div className="flex flex-col border-t border-line px-2 pt-2">
      <div className="flex items-center justify-between">
        <span className="text-xs text-fg-3">Thinking effort</span>
        <span className="text-sm text-fg">{effortName(stops[value] ?? null)}</span>
      </div>
      <Slider
        label="Thinking effort"
        stops={stops.map(effortName)}
        value={value}
        onChange={setMoving}
        onCommit={(next) => onChange(stops[next] ?? null)}
      />
      <div className="flex justify-between text-xs text-fg-3">
        <span>{stops[0] ? "Faster" : "Default"}</span>
        <span>Smarter</span>
      </div>
    </div>
  );
}
