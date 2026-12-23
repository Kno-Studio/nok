import { activeSpace, type ThreadState } from "@nok/client-runtime";
import { useEffect } from "react";
import { useNok } from "@/state/session";
import { useTerminals } from "@/state/terminals";
import { syncTabs } from "@/state/workbench";

/** Keeps the open thread's terminal tabs in step with what runs. Mounted once. */
export function useSyncedTabs(thread: ThreadState | undefined) {
  const terminals = useTerminals();
  const selected = useNok((s) => activeSpace(s)?.id);
  // After a reload the open thread is known by id before it arrives.
  const settled = useNok((s) => s.activeThreadId === (thread?.id ?? null));
  const spaceId = settled ? (thread ? thread.spaceId : selected) : undefined;
  const threadId = thread?.id ?? null;
  useEffect(() => {
    if (spaceId && terminals) syncTabs({ spaceId, threadId }, terminals);
  }, [spaceId, threadId, terminals]);
}
