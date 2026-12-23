import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { cn } from "cn";
import { Check } from "lucide-react";

interface Choice {
  id: string;
  label: string;
  hint?: string | null;
}

/** Options in rows, to pick one of or, with `multiple`, any of. Arrow keys move between them. */
function ChoiceList({
  label,
  options,
  value,
  onChange,
  multiple = false,
  disabled = false,
  className,
}: {
  label: string;
  options: Choice[];
  value: string[];
  onChange: (value: string[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <ToggleGroup
      data-slot="choice-list"
      aria-label={label}
      orientation="vertical"
      multiple={multiple}
      disabled={disabled}
      value={value}
      // Without `multiple`, pressing the chosen one again would clear it.
      onValueChange={(next) => (multiple || next.length > 0) && onChange(next)}
      className={cn("flex flex-col gap-0.5", className)}
    >
      {options.map((option) => (
        <Toggle
          key={option.id}
          value={option.id}
          className="group/choice flex min-h-row w-full items-center gap-2 rounded-control px-2 py-1 text-left text-sm outline-none hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink disabled:pointer-events-none disabled:opacity-40 data-pressed:bg-hover"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-ink">{option.label}</span>
            {option.hint && <span className="text-fg-3">{option.hint}</span>}
          </span>
          <Check
            aria-hidden="true"
            className="size-3.5 shrink-0 text-fg-3 opacity-0 group-data-pressed/choice:opacity-100"
            strokeWidth={2}
          />
        </Toggle>
      ))}
    </ToggleGroup>
  );
}

export { type Choice, ChoiceList };
