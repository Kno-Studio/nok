import type { ThreadState } from "@nok/client-runtime";
import { AGENT_NAMES } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { getSession } from "@/state/session";

/** Takes the composer's place in a sub-thread: its agent runs it, so there's nothing to send. */
export function SubthreadBar({ thread, running }: { thread: ThreadState; running: boolean }) {
  const session = getSession();
  const { parent } = thread;
  if (!parent) return null;
  return (
    <div className="flex items-center gap-2 rounded-panel glass px-4 py-3 text-sm">
      <span className="min-w-0 flex-1 truncate text-fg-3">
        Started by {AGENT_NAMES[thread.agent]}
      </span>
      {running && parent.canStop && (
        <Button variant="ghost" onClick={session.interrupt}>
          Stop
        </Button>
      )}
      <Button variant="soft" onClick={() => session.openThread(parent.id)}>
        Main thread
      </Button>
    </div>
  );
}
