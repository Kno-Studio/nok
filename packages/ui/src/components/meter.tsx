import { cn } from "cn";

/** How much is left of something that runs out. It turns amber when low and red when nearly gone. */
function Meter({ label, left, className }: { label: string; left: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(left)));
  return (
    <span
      role="img"
      aria-label={`${label}: ${pct}% left`}
      data-slot="meter"
      className={cn("block h-1 overflow-hidden rounded-full bg-line-strong", className)}
    >
      <span
        className={cn(
          "block h-full rounded-full transition-[width]",
          pct <= 5 ? "bg-danger" : pct <= 20 ? "bg-tint-edit" : "bg-fg-2",
        )}
        style={{ width: `${pct}%` }}
      />
    </span>
  );
}

export { Meter };
