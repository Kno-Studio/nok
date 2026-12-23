import { cn } from "cn";
import { ChevronRight } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Reveal } from "./reveal";

/** One quiet line for everything an agent did in a turn. Its steps, if any, open below on click. */
function WorkRow({
  label,
  time,
  now,
  working = false,
  children,
}: {
  label: string;
  time?: string | null;
  /** What it's doing at the moment, cut to one line. */
  now?: ReactNode;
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
        className="flex h-row max-w-full items-center gap-1.5 self-start rounded-row text-left text-sm text-fg-3 outline-none focus-visible:bg-hover enabled:hover:text-fg disabled:cursor-default"
      >
        <span className={cn("shrink-0", working && "animate-pulse text-fg")}>{label}</span>
        {time && (
          // A ticking clock would be read out every second.
          <span aria-live="off" className="shrink-0 font-mono text-xs">
            {time}
          </span>
        )}
        {now && <span className="min-w-0 truncate pl-1">{now}</span>}
        {children && (
          <ChevronRight
            aria-hidden="true"
            className={cn("size-3.5 shrink-0 transition-transform", open && "rotate-90")}
            strokeWidth={1.75}
          />
        )}
      </button>
      {children && <Reveal open={open}>{children}</Reveal>}
    </div>
  );
}

export { WorkRow };
