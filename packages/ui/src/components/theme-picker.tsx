import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { cn } from "cn";

/** The app in miniature. `data-palette` gives everything inside that theme's own colours. */
function Preview({ palette }: { palette: string }) {
  return (
    <span
      data-palette={palette}
      aria-hidden="true"
      className="flex h-16 overflow-hidden rounded-row bg-canvas ring-1 ring-line"
    >
      <span className="flex w-1/3 flex-col gap-1.5 border-r border-edge bg-raised p-2">
        <span className="h-1 w-full rounded-full bg-fg-3" />
        <span className="h-1 w-2/3 rounded-full bg-fg-4" />
        <span className="h-1 w-4/5 rounded-full bg-fg-4" />
      </span>
      <span className="flex flex-1 flex-col gap-1.5 p-2">
        <span className="h-1 w-3/4 rounded-full bg-fg" />
        <span className="h-1 w-1/2 rounded-full bg-fg-3" />
        <span className="mt-auto flex gap-1">
          <span className="size-2 rounded-full bg-tint-edit" />
          <span className="size-2 rounded-full bg-tint-run" />
          <span className="size-2 rounded-full bg-tint-look" />
          <span className="ml-auto h-2 w-4 rounded-full bg-ink" />
        </span>
      </span>
    </span>
  );
}

/** One theme out of several, each shown in its own colours. */
function ThemePicker<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <ToggleGroup
      data-slot="theme-picker"
      aria-label={label}
      value={[value]}
      // Pressing the chosen one again would clear it.
      onValueChange={([next]) => next && onChange(next as T)}
      className={cn(
        "grid grid-cols-[repeat(auto-fill,minmax(--spacing(32),1fr))] gap-3",
        className,
      )}
    >
      {options.map((option) => (
        <Toggle
          key={option.id}
          value={option.id}
          className="group/theme flex flex-col gap-1.5 text-xs text-fg-3 outline-none hover:text-fg data-pressed:font-semibold data-pressed:text-fg"
        >
          <span className="rounded-panel p-0.5 ring-2 ring-transparent group-focus-visible/theme:ring-line-strong group-data-pressed/theme:ring-ink">
            <Preview palette={option.id} />
          </span>
          {option.label}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}

export { ThemePicker };
