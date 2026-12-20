import { cn } from "cn";
import type { LucideIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

export type ToolTone = "default" | "pending" | "denied" | "failed";

/**
 * One agent tool call: icon, a plain-language label, mono meta on the right. Output, if any,
 * opens below on click. Flat: no card, no rule.
 */
function ToolRow({
  icon: Icon,
  label,
  meta,
  tone = "default",
  output,
  nested = false,
  action,
}: {
  icon: LucideIcon;
  label: string;
  meta?: string;
  tone?: ToolTone;
  output?: string;
  nested?: boolean;
  /** A secondary control shown on hover, e.g. "show this file". */
  action?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const hasOutput = Boolean(output?.trim());
  return (
    <div data-slot="tool-row" className={cn("group/tool relative", nested && "pl-6")}>
      {action && (
        <div className="absolute top-0 right-0 flex h-row items-center opacity-0 group-hover/tool:opacity-100 focus-within:opacity-100">
          {action}
        </div>
      )}
      <button
        type="button"
        disabled={!hasOutput}
        aria-expanded={hasOutput ? open : undefined}
        onClick={() => setOpen((o) => !o)}
        className="flex h-row w-full items-center gap-2 rounded-row text-left text-sm text-fg-2 outline-none focus-visible:bg-hover enabled:hover:text-fg disabled:cursor-default"
      >
        <Icon aria-hidden="true" className="size-4 shrink-0 text-fg-3" strokeWidth={1.75} />
        <span className="min-w-0 flex-1 truncate">{label}</span>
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
      {open && hasOutput && (
        <pre className="mt-1 mb-2 max-h-60 overflow-auto rounded-row bg-raised px-3 py-2 font-mono text-xs whitespace-pre-wrap text-fg-2">
          {output}
        </pre>
      )}
    </div>
  );
}

export { ToolRow };
