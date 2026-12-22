import { cn } from "cn";
import { ChevronRight } from "lucide-react";
import { type ReactNode, useState } from "react";

/** One quiet line for everything an agent did in a turn. Its steps, if any, open below on click. */
function WorkRow({
  label,
  time,
  working = false,
  children,
}: {
  label: string;
  time?: string | null;
  working?: boolean;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div data-slot="work-row" className="flex flex-col">
      <button
        type="button"
        disabled={!children}
        aria-expanded={children ? open : undefined}
        onClick={() => setOpen((o) => !o)}
        className="flex h-row items-center gap-1.5 self-start rounded-row text-left text-sm text-fg-3 outline-none focus-visible:bg-hover enabled:hover:text-fg disabled:cursor-default"
      >
        <span className={cn(working && "animate-pulse text-fg")}>{label}</span>
        {time && (
          // A ticking clock would be read out every second.
          <span aria-live="off" className="font-mono text-xs">
            {time}
          </span>
        )}
        {children && (
          <ChevronRight
            aria-hidden="true"
            className={cn("size-3.5 transition-transform", open && "rotate-90")}
            strokeWidth={1.75}
          />
        )}
      </button>
      {open && children && <div className="flex flex-col">{children}</div>}
    </div>
  );
}

export { WorkRow };
