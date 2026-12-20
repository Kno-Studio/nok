import { cn } from "cn";

/** Keyboard chip, e.g. ⌘K. Mono, hairline border. */
function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "pointer-events-none inline-flex items-center rounded-kbd border border-line bg-surface px-1.25 py-0.75 font-mono text-kbd text-fg-muted select-none",
        className,
      )}
      {...props}
    />
  );
}

export { Kbd };
