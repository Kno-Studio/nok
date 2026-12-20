import type { PlanStep } from "@nok/contracts";
import { cn } from "cn";
import { Check } from "lucide-react";

export function PlanBlock({ steps }: { steps: PlanStep[] }) {
  return (
    <section aria-label="Plan" className="flex flex-col gap-1">
      <h3 className="text-xs text-fg-3">Plan</h3>
      <ol className="flex flex-col">
        {steps.map((step, i) => (
          <li
            // Steps have no ids; position is their identity within one plan.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above.
            key={i}
            className={cn(
              "flex min-h-6 items-start gap-2 py-0.5 text-sm",
              step.status === "completed" && "text-fg-3 line-through decoration-fg-4",
              step.status === "in_progress" && "font-semibold text-fg",
              step.status === "pending" && "text-fg-2",
            )}
          >
            <span className="flex size-5 shrink-0 items-center justify-center">
              {step.status === "completed" ? (
                <Check aria-label="Done" className="size-3.5" strokeWidth={2} />
              ) : step.status === "in_progress" ? (
                <span
                  role="img"
                  aria-label="In progress"
                  className="size-1.5 animate-pulse rounded-full bg-ink"
                />
              ) : (
                <span
                  role="img"
                  aria-label="To do"
                  className="size-2 rounded-full border border-fg-4"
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
