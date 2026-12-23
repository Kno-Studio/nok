import type { ThreadState } from "@nok/client-runtime";
import { planProgress } from "./PlanBlock";

/** One quiet line above the composer. The chat's work row says how long the agent has worked. */
export function StatusLine({ thread }: { thread: ThreadState }) {
  const step = planProgress(thread.plan);
  const commits = thread.lastCommit;

  let status: React.ReactNode = null;
  if (thread.status === "waiting") {
    const asks = thread.items.some((it) => it.kind === "approval" && it.approval.questions);
    status = (
      <span className="font-semibold text-ink">
        {asks ? "Has a question for you" : "Needs your approval"}
      </span>
    );
  } else if (thread.status === "running") {
    status = step;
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
