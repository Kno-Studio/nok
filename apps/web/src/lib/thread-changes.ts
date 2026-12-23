import type { ThreadsState } from "@nok/client-runtime";

export type ThreadChangeKind = "approval" | "failed" | "finished";

export interface ThreadChange {
  threadId: string;
  title: string;
  kind: ThreadChangeKind;
}

/**
 * Threads that started waiting, failed or finished between two snapshots. The first snapshot
 * (before === null or seq 0) yields nothing, so a reload doesn't replay old news.
 */
export function threadChanges(before: ThreadsState | null, now: ThreadsState): ThreadChange[] {
  if (!before || before.seq === 0) return [];
  const changes: ThreadChange[] = [];
  for (const id of now.order) {
    const thread = now.byId[id];
    const was = before.byId[id];
    if (!thread || !was || thread.status === was.status) continue;
    const kind: ThreadChangeKind | null =
      thread.status === "waiting"
        ? "approval"
        : thread.status === "failed"
          ? "failed"
          : thread.status === "idle" && was.status === "running"
            ? "finished"
            : null;
    // A sub-thread's result matters to its main thread, which says when it's done.
    if (kind === "finished" && thread.parent) continue;
    if (kind) changes.push({ threadId: id, title: thread.title, kind });
  }
  return changes;
}

const VERBS: Record<ThreadChangeKind, string> = {
  approval: "needs approval",
  failed: "failed",
  finished: "finished",
};

export const changeText = (c: ThreadChange) => `${c.title} ${VERBS[c.kind]}`;
