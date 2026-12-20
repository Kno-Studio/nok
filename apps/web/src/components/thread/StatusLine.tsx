import type { ThreadState } from "@nok/client-runtime";
import { AGENT_NAMES } from "@nok/contracts";
import { useElapsed } from "@/hooks/useElapsed";
import { planName } from "@/lib/agents";
import { useNok } from "@/state/session";
import { planProgress } from "./PlanBlock";
import { UsageMeter } from "./UsageMeter";

/** One quiet line above the composer: what the thread is doing, and how much plan is left. */
export function StatusLine({ thread }: { thread?: ThreadState }) {
  const usage = useNok((s) => s.threads.usage);
  const newAgent = useNok((s) => s.newThreadAgent);
  const agent = thread?.agent ?? newAgent;
  const plan = useNok((s) => planName(s.agents, agent));
  const busy = thread?.status === "running" || thread?.status === "waiting";
  const elapsed = useElapsed(busy ? (thread?.turnStartedAt ?? null) : null);
  const step = planProgress(thread?.plan ?? null);
  const commits = thread?.lastCommit;

  let status: React.ReactNode = null;
  if (thread && elapsed) {
    status =
      thread.status === "waiting" ? (
        <span className="font-semibold text-ink">Needs your approval</span>
      ) : (
        <>
          {AGENT_NAMES[agent]} is working{step && ` · ${step}`} ·{" "}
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

  if (!status && usage?.usedPercent == null) return null;
  return (
    <div className="flex h-6 items-center gap-4 px-1 text-xs text-fg-3">
      <span role="status" className="min-w-0 flex-1 truncate">
        {status}
      </span>
      {usage?.usedPercent != null && (
        <UsageMeter plan={plan} percentLeft={100 - usage.usedPercent} />
      )}
    </div>
  );
}
