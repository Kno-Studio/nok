import type { ThreadState, ThreadsState } from "@nok/client-runtime";
import type { Space } from "@nok/contracts";

export interface WorkingThread {
  thread: ThreadState;
  space: Space;
}

const isWorking = (t: ThreadState) => t.status === "running" || t.status === "waiting";

/** Busy threads of every profile: the ones waiting for the user first, then the longest running. */
export function workingThreads(threads: ThreadsState, spaces: Space[] | null): WorkingThread[] {
  const spaceById = new Map(spaces?.map((s) => [s.id, s]));
  return threads.order
    .flatMap((id) => {
      const thread = threads.byId[id];
      const space = thread?.spaceId ? spaceById.get(thread.spaceId) : undefined;
      return thread && space && isWorking(thread) ? [{ thread, space }] : [];
    })
    .sort(
      (a, b) =>
        Number(b.thread.status === "waiting") - Number(a.thread.status === "waiting") ||
        (a.thread.turnStartedAt ?? 0) - (b.thread.turnStartedAt ?? 0),
    );
}
