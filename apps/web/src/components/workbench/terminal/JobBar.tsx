import { AGENT_NAMES, type TerminalInfo } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { toast } from "@nok/ui/components/sonner";
import { getSession } from "@/state/session";

/** Whose background job this is, how it ended, and Stop where the agent allows it. */
export function JobBar({ terminal }: { terminal: TerminalInfo }) {
  const { job, exited, exitCode, terminalId } = terminal;
  if (!job) return null;
  const agent = AGENT_NAMES[job.agent];
  const stop = () => {
    getSession()
      .request("terminal.stop", { terminalId })
      .catch((err: Error) => toast(err.message));
  };
  return (
    <div className="flex min-h-row shrink-0 items-center justify-between gap-4 px-4 py-1">
      <span className="min-w-0 text-xs text-fg-3">
        {!exited
          ? job.canStop
            ? `${agent} is running this in the background`
            : `${agent} is running this in the background. Stop the thread to end it.`
          : exitCode === null
            ? "Ended"
            : `Ended with exit code ${exitCode}`}
      </span>
      {!exited && job.canStop && (
        <Button variant="ghost" onClick={stop}>
          Stop
        </Button>
      )}
    </div>
  );
}
