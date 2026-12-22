import type { ThreadState } from "@nok/client-runtime";
import { useMemo } from "react";
import { listedSubthreads } from "@/lib/subthreads";
import { useNok } from "@/state/session";
import { ThreadRow } from "./ThreadRow";

/** A thread, with the ones its agents started under it. */
export function ThreadFamily({
  thread,
  activeThreadId,
  last,
}: {
  thread: ThreadState;
  activeThreadId: string | null;
  /** Nothing follows it in its project. */
  last: boolean;
}) {
  const threads = useNok((s) => s.threads);
  const children = useMemo(
    () => listedSubthreads(threads, thread, activeThreadId),
    [threads, thread, activeThreadId],
  );
  return (
    <>
      <ThreadRow
        thread={thread}
        active={thread.id === activeThreadId}
        lines={[last ? "last" : "branch"]}
      />
      {children.map((child, index) => (
        <ThreadRow
          key={child.id}
          thread={child}
          active={child.id === activeThreadId}
          lines={[last ? "none" : "through", index === children.length - 1 ? "last" : "branch"]}
        />
      ))}
    </>
  );
}
