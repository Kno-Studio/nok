import { subthreadsOf, type ThreadState, type ThreadsState } from "@nok/client-runtime";

const isBusy = (t: ThreadState) => t.status === "running" || t.status === "waiting";

/** The sub-threads to list under a thread: all while one of the family is open, else the busy. */
export function listedSubthreads(
  threads: ThreadsState,
  thread: ThreadState,
  activeId: string | null,
): ThreadState[] {
  const children = subthreadsOf(threads, thread.id);
  const open = thread.id === activeId || children.some((t) => t.id === activeId);
  return open ? children : children.filter(isBusy);
}
