import type { ThreadState } from "@nok/client-runtime";
import { AGENT_NAMES } from "@nok/contracts";
import { useElapsed } from "@/hooks/useElapsed";
import { planProgress } from "./PlanBlock";

/** One quiet line above the composer: what the thread is doing. */
export function StatusLine({ thread }: { thread: ThreadState }) {
  const busy = thread.status === "running" || thread.status === "waiting";
  const elapsed = useElapsed(busy ? thread.turnStartedAt : null);
  const step = planProgress(thread.plan);
  const commits = thread.lastCommit;

  let status: React.ReactNode = null;
  if (elapsed) {
    status =
      thread.status === "waiting" ? (
        <span className="font-semibold text-ink">Needs your approval</span>
      ) : (
        <>
          {AGENT_NAMES[thread.agent]} is working{step && ` · ${step}`} ·{" "}
          <span className="font-mono">{elapsed}</span>
        </>
      );
  } else if (commits?.length) {
    status = (
      <>
        Committed{" "}
        <span className="font-mono text-fg-2">{commits.map((c) => c.sha).join(", ")}</span>
      </>
    );
  }

  if (!status) return null;
  return (
    <div className="flex h-6 items-center gap-4 px-1 text-xs text-fg-3">
      <span role="status" className="min-w-0 flex-1 truncate">
        {status}
      </span>
    </div>
  );
}
