import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import { cn } from "cn";

interface SliderProps {
  label: string;
  /** What each stop is called, lowest first. */
  stops: string[];
  value: number;
  /** While it moves. */
  onChange: (value: number) => void;
  /** Once it's let go. */
  onCommit: (value: number) => void;
  className?: string;
}

/** Picks one of a few named steps. */
function Slider({ label, stops, value, onChange, onCommit, className }: SliderProps) {
  const last = stops.length - 1;
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      className={cn("w-full", className)}
      value={value}
      min={0}
      max={last}
      thumbAlignment="edge"
      onValueChange={onChange}
      onValueCommitted={onCommit}
    >
      <SliderPrimitive.Control className="relative flex h-row w-full touch-none items-center select-none">
        <SliderPrimitive.Track
          data-slot="slider-track"
          className="relative h-1 w-full rounded-full bg-line-strong"
        >
          <SliderPrimitive.Indicator
            data-slot="slider-range"
            className="rounded-full bg-fg-2 transition-[width] duration-100"
          />
          <span className="absolute inset-x-1.5 inset-y-0 flex items-center justify-between">
            {stops.map((stop) => (
              <span key={stop} className="size-1 rounded-full bg-fg-4" />
            ))}
          </span>
          <SliderPrimitive.Thumb
            data-slot="slider-thumb"
            aria-label={label}
            getAriaValueText={(_, at) => stops[at] ?? ""}
            className="block size-4 rounded-full bg-fg shadow-float transition-[inset-inline-start] duration-100 outline-none after:absolute after:-inset-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
          />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}

export { Slider };
