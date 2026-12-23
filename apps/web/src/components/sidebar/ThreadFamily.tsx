import type { ThreadState } from "@nok/client-runtime";
import { Reveal } from "@nok/ui/components/reveal";
import { useMemo, useState } from "react";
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
  const listed = useMemo(
    () => listedSubthreads(threads, thread, activeThreadId),
    [threads, thread, activeThreadId],
  );
  // Still shown while they slide shut.
  const [children, setChildren] = useState(listed);
  if (listed.length > 0 && listed !== children) setChildren(listed);
  return (
    <>
      <ThreadRow
        thread={thread}
        active={thread.id === activeThreadId}
        lines={[last ? "last" : "branch"]}
      />
      {children.length > 0 && (
        <Reveal open={listed.length > 0}>
          {children.map((child, index) => (
            <ThreadRow
              key={child.id}
              thread={child}
              active={child.id === activeThreadId}
              lines={[last ? "none" : "through", index === children.length - 1 ? "last" : "branch"]}
            />
          ))}
        </Reveal>
      )}
    </>
  );
}
