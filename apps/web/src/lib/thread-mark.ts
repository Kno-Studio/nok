import type { ThreadState } from "@nok/client-runtime";
import type { StatusMarkKind } from "@nok/ui/components/status-mark";

/** Nothing for a finished, read thread, so the ones that need you stand out. */
export function markFor(thread: ThreadState): StatusMarkKind | null {
  if (thread.status !== "idle") return thread.status;
  return thread.unread ? "unread" : null;
}
