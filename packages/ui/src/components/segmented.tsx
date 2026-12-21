import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { cn } from "cn";

/** One choice out of a few, all in view. */
function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <ToggleGroup
      data-slot="segmented"
      aria-label={label}
      value={value ? [value] : []}
      // Pressing the chosen one again would clear it.
      onValueChange={([next]) => next && onChange(next as T)}
      className={cn("inline-flex rounded-row bg-canvas p-0.5", className)}
    >
      {options.map((option) => (
        <Toggle
          key={option.id}
          value={option.id}
          className="h-control rounded-control px-3 text-xs whitespace-nowrap text-fg-3 transition-colors outline-none hover:text-fg focus-visible:outline-2 focus-visible:outline-ink data-pressed:bg-selected data-pressed:font-semibold data-pressed:text-fg"
        >
          {option.label}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}

export { Segmented };
