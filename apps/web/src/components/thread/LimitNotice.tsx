import { Button } from "@/components/ui/button";
import type { RateLimitView } from "@/lib/thread-store";
import { clock, until } from "@/lib/time";

interface LimitNoticeProps {
  plan: string;
  limit: RateLimitView | null;
  scheduled: { at: number } | null;
  onResumeAt: (at: number) => void;
  onStop: () => void;
}

export function LimitNotice({ plan, limit, scheduled, onResumeAt, onStop }: LimitNoticeProps) {
  const resetsAt = limit?.resetsAt ?? null;
  const window = limit?.window ? `${limit.window} ` : "";
  return (
    <div
      role="status"
      className="flex flex-col gap-2 border-l-2 border-ink py-1 pl-3 text-note text-fg-2"
    >
      <p>
        <span className="font-medium text-ink">
          {plan} {window}limit reached.
        </span>{" "}
        {resetsAt
          ? `Resets at ${clock(resetsAt)}, in ${until(resetsAt)}.`
          : "Claude didn’t say when it resets."}
      </p>
      <div className="flex items-center gap-2">
        {scheduled ? (
          <>
            <span className="text-fg-muted">Continues at {clock(scheduled.at)}.</span>
            <Button variant="ghost" size="sm" onClick={onStop}>
              Cancel
            </Button>
          </>
        ) : (
          <>
            {resetsAt && (
              <Button size="sm" onClick={() => onResumeAt(resetsAt + 60_000)}>
                Resume at {clock(resetsAt + 60_000)}
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={onStop}>
              Stop here
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
