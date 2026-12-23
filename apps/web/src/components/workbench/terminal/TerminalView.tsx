import { Button } from "@nok/ui/components/button";
import { EmptyState } from "@nok/ui/components/empty-state";
import { Loading, SkeletonLines } from "@nok/ui/components/skeleton";
import { useEffect, useState } from "react";
import { useNok } from "@/state/session";
import { useTerminals } from "@/state/terminals";
import { restartTerminal, type Scope } from "@/state/workbench";
import { JobBar } from "./JobBar";
import { XtermView } from "./XtermView";

/** One terminal tab. Shells end with the daemon, so a tab that outlived its shell starts another. */
export function TerminalView({ scope, terminalId }: { scope: Scope; terminalId: string }) {
  const connected = useNok((s) => s.status === "connected");
  const all = useTerminals();
  const [error, setError] = useState<string | null>(null);
  const terminal = all?.find((t) => t.terminalId === terminalId);
  const gone = connected && all !== null && !terminal;
  const { spaceId, threadId } = scope;

  useEffect(() => {
    if (!gone || error) return;
    restartTerminal({ spaceId, threadId }, terminalId).catch((e: Error) => setError(e.message));
  }, [gone, error, spaceId, threadId, terminalId]);

  if (error) {
    return (
      <EmptyState
        title="Couldn’t start a shell"
        action={
          <Button variant="ghost" onClick={() => setError(null)}>
            Try again
          </Button>
        }
      >
        {error}
      </EmptyState>
    );
  }
  if (!terminal) {
    return (
      <Loading label="Starting a shell" className="px-4 pt-3">
        <SkeletonLines lines={2} />
      </Loading>
    );
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <JobBar terminal={terminal} />
      <div className="min-h-0 flex-1">
        <XtermView
          terminalId={terminalId}
          exited={terminal.exited}
          readOnly={terminal.job !== null}
        />
      </div>
    </div>
  );
}
