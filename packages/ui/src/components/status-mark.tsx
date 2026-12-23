import { cn } from "cn";
import { Check, Pause, X } from "lucide-react";

export type StatusMarkKind = "running" | "waiting" | "paused" | "failed" | "done" | "unread";

const LABELS: Record<StatusMarkKind, string> = {
  running: "Running",
  waiting: "Needs approval",
  paused: "Paused",
  failed: "Failed",
  done: "Done",
  unread: "Done, unread",
};

/** A 16px thread state glyph. Only failure has colour. */
function StatusMark({ kind, className }: { kind: StatusMarkKind; className?: string }) {
  const label = LABELS[kind];
  return (
    <span
      role="img"
      aria-label={label}
      className={cn("flex size-4 shrink-0 items-center justify-center", className)}
    >
      {kind === "running" && <span className="size-1.5 animate-pulse rounded-full bg-ink" />}
      {kind === "waiting" && <span className="size-2 rounded-full border-2 border-ink" />}
      {kind === "unread" && <span className="size-2 rounded-full bg-ink" />}
      {kind === "paused" && <Pause className="size-3 text-ink" strokeWidth={2} />}
      {kind === "failed" && <X className="size-3 text-danger" strokeWidth={2} />}
      {kind === "done" && <Check className="size-3 text-fg-3" strokeWidth={2} />}
    </span>
  );
}

export { StatusMark };
