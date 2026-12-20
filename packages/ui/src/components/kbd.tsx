import { cn } from "cn";

/** Keyboard chip, e.g. ⌘K. Mono on the hover surface; no border. */
function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "pointer-events-none inline-flex h-5 min-w-5 items-center justify-center rounded-control bg-hover px-1 font-mono text-xs text-fg-3 select-none",
        className,
      )}
      {...props}
    />
  );
}

export { Kbd };
