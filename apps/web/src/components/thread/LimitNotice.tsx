import type { RateLimitView } from "@nok/client-runtime";
import { Button } from "@nok/ui/components/button";
import { NoticeRow } from "@nok/ui/components/notice-row";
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
  const resumeAt = resetsAt ? resetsAt + 60_000 : null;
  return (
    <NoticeRow
      actions={
        scheduled ? (
          <>
            <span className="text-fg-3">Continues at {clock(scheduled.at)}.</span>
            <Button variant="ghost" onClick={onStop}>
              Cancel
            </Button>
          </>
        ) : (
          <>
            {resumeAt && (
              <Button onClick={() => onResumeAt(resumeAt)}>Resume at {clock(resumeAt)}</Button>
            )}
            <Button variant="ghost" onClick={onStop}>
              Stop here
            </Button>
          </>
        )
      }
    >
      <span className="font-semibold text-fg">
        {plan} {window}limit reached.
      </span>{" "}
      {resetsAt
        ? `Resets at ${clock(resetsAt)}, in ${until(resetsAt)}.`
        : "Claude didn’t say when it resets."}
    </NoticeRow>
  );
}
