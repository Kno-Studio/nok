import { cn } from "cn";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Reveal } from "./reveal";
import { type Tint, tintText } from "./tint";

export type ToolTone = "default" | "pending" | "denied" | "failed";

/**
 * One agent tool call: a tinted icon, what it did, and mono meta on the right. Details, if any,
 * open below on click. Flat: no card, no rule.
 */
function ToolRow({
  icon: Icon,
  tint,
  children,
  meta,
  tone = "default",
  details,
  nested = false,
  action,
}: {
  icon: LucideIcon;
  tint?: Tint;
  children: ReactNode;
  meta?: ReactNode;
  tone?: ToolTone;
  details?: ReactNode;
  nested?: boolean;
  /** A secondary control shown on hover, e.g. "show this file". */
  action?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const color = tone === "failed" ? "text-danger" : tint ? tintText[tint] : "text-fg-3";
  return (
    <div data-slot="tool-row" className={cn("group/tool relative", nested && "pl-6")}>
      {action && (
        <div className="absolute top-0 right-0 flex h-row items-center opacity-0 group-hover/tool:opacity-100 focus-within:opacity-100">
          {action}
        </div>
      )}
      <button
        type="button"
        disabled={!details}
        aria-expanded={details ? open : undefined}
        onClick={() => setOpen((o) => !o)}
        className="group/row flex h-row w-full items-center gap-2 rounded-row text-left text-sm text-fg-2 outline-none focus-visible:bg-hover enabled:hover:text-fg disabled:cursor-default"
      >
        <span className={cn("relative size-4 shrink-0", color)}>
          <Icon
            aria-hidden="true"
            className="size-4 group-enabled/row:group-hover/row:opacity-0"
            strokeWidth={1.75}
          />
          <ChevronRight
            aria-hidden="true"
            className={cn(
              "absolute inset-0 size-4 opacity-0 transition-transform group-enabled/row:group-hover/row:opacity-100",
              open && "rotate-90",
            )}
            strokeWidth={1.75}
          />
        </span>
        <span className="min-w-0 flex-1 truncate">{children}</span>
        <span
          className={cn(
            "shrink-0 font-mono text-xs",
            action && "group-hover/tool:invisible",
            tone === "default" && "text-fg-3",
            tone === "denied" && "text-ink",
            tone === "failed" && "text-danger",
            tone === "pending" && "animate-pulse text-fg-3",
          )}
        >
          {tone === "pending" ? "…" : meta}
        </span>
      </button>
      {details && (
        <Reveal open={open} className="pt-1 pb-2">
          {details}
        </Reveal>
      )}
    </div>
  );
}

export { ToolRow };
