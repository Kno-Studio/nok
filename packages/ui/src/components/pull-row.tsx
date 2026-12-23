import { cn } from "cn";
import { Check, CircleDot, X } from "lucide-react";
import type * as React from "react";
import { LineCounts } from "./line-counts";
import { PullMark, type PullMarkState } from "./pull-mark";

export type PullRowChecks = "passing" | "failing" | "pending";

const CHECKS = {
  passing: { icon: Check, label: "Checks passed", text: "text-add-fg" },
  failing: { icon: X, label: "Checks failed", text: "text-danger" },
  pending: { icon: CircleDot, label: "Checks running", text: "text-fg-3" },
};

/** A pull request on two lines: its title, then where it stands and how big it is. */
function PullRow({
  state,
  title,
  place,
  checks,
  additions,
  deletions,
  trailing,
  className,
  ...props
}: Omit<React.ComponentProps<"button">, "title" | "children"> & {
  state: PullMarkState;
  title: string;
  /** Its repo and number. */
  place: string;
  checks?: PullRowChecks | null;
  additions: number;
  deletions: number;
  trailing?: React.ReactNode;
}) {
  const check = checks && CHECKS[checks];
  return (
    <button
      type="button"
      data-slot="pull-row"
      title={title}
      className={cn(
        "flex w-full min-w-0 shrink-0 flex-col gap-0.5 rounded-row px-2 py-1.5 text-left outline-none transition-colors hover:bg-hover focus-visible:bg-hover",
        className,
      )}
      {...props}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm text-fg">{title}</span>
        {trailing}
      </span>
      <span className="flex min-w-0 items-center gap-1.5 text-xs text-fg-3">
        <PullMark state={state} label />
        <span aria-hidden="true">·</span>
        <span className="min-w-0 truncate">{place}</span>
        {check && (
          <check.icon
            aria-label={check.label}
            className={cn("size-3 shrink-0", check.text)}
            strokeWidth={2}
          />
        )}
        <span className="ml-auto pl-2">
          <LineCounts additions={additions} deletions={deletions} />
        </span>
      </span>
    </button>
  );
}

export { PullRow };
