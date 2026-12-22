import { RunningRow } from "@nok/ui/components/running-row";
import { stopJob, useTerminals } from "@/state/terminals";
import { showTab } from "@/state/workbench";

/** The servers and commands the thread's agent left running. They go on between messages. */
export function RunningJobs({ threadId }: { threadId: string }) {
  const jobs = useTerminals()?.filter((t) => t.threadId === threadId && t.job && !t.exited);
  if (!jobs?.length) return null;
  return (
    <div className="flex flex-col rounded-row glass px-1">
      {jobs.map(({ terminalId, title, job }) => (
        <RunningRow
          key={terminalId}
          onOpen={() => showTab({ kind: "terminal", terminalId, number: 0, job: true })}
          onStop={job?.canStop ? () => void stopJob(terminalId) : undefined}
        >
          {title}
        </RunningRow>
      ))}
    </div>
  );
}
