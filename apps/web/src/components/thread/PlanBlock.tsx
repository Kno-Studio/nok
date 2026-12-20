import type { PlanStep } from "@nok/contracts";
import { cn } from "cn";
import { Check } from "lucide-react";

export function PlanBlock({ steps }: { steps: PlanStep[] }) {
  return (
    <section
      aria-label="Plan"
      className="flex flex-col gap-1.5 border-l-2 border-panel-line py-1 pl-3.5"
    >
      <span className="text-meta font-medium text-fg-subtle uppercase tracking-wide">Plan</span>
      <ol className="flex flex-col gap-1">
        {steps.map((step, i) => (
          <li
            // Steps have no ids; position is their identity within one plan.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above.
            key={i}
            className={cn(
              "flex items-start gap-2.5 text-sm",
              step.status === "completed" && "text-fg-subtle line-through decoration-fg-faint",
              step.status === "in_progress" && "font-medium text-ink",
              step.status === "pending" && "text-fg-2",
            )}
          >
            <span className="mt-0.5 flex size-3.5 shrink-0 items-center justify-center">
              {step.status === "completed" ? (
                <Check aria-label="Done" className="size-3.5" strokeWidth={2} />
              ) : step.status === "in_progress" ? (
                <span
                  role="img"
                  aria-label="In progress"
                  className="size-1.5 animate-nok-pulse rounded-full bg-ink"
                />
              ) : (
                <span
                  role="img"
                  aria-label="To do"
                  className="size-2 rounded-full border border-fg-faint"
                />
              )}
            </span>
            {step.text}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function planProgress(steps: PlanStep[] | null): string | null {
  if (!steps || steps.length === 0) return null;
  const done = steps.filter((s) => s.status === "completed").length;
  if (done === steps.length) return null;
  return `Step ${Math.min(done + 1, steps.length)} of ${steps.length}`;
}
