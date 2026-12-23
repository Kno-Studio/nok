import { AGENT_NAMES, type TerminalInfo } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { stopJob } from "@/state/terminals";

/** Whose background job this is, how it ended, and Stop where the agent allows it. */
export function JobBar({ terminal }: { terminal: TerminalInfo }) {
  const { job, exited, exitCode, terminalId } = terminal;
  if (!job) return null;
  const agent = AGENT_NAMES[job.agent];
  return (
    <div className="flex min-h-row shrink-0 items-center justify-between gap-4 px-4 py-1">
      <span className="min-w-0 text-xs text-fg-3">
        {!exited
          ? `${agent} is running this in the background`
          : exitCode === null
            ? "Ended"
            : `Ended with exit code ${exitCode}`}
      </span>
      {!exited && job.canStop && (
        <Button variant="ghost" onClick={() => stopJob(terminalId)}>
          Stop
        </Button>
      )}
    </div>
  );
}
