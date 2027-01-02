import type { ThreadPush } from "@nok/contracts";

const isEdit = (p: ThreadPush) => p.kind === "event" && p.event.type === "file_edit";

/**
 * The pushes left once deleted threads are erased. Two things outlive a deleted thread, because
 * replay builds other threads from them: what a fork was copied from, until the fork goes too,
 * and the paths a sub-thread edited, which count as its parent's.
 */
export function withoutDeleted(pushes: ThreadPush[]): ThreadPush[] {
  const deleted = new Set(pushes.flatMap((p) => (p.kind === "thread_deleted" ? p.threadId : [])));
  if (deleted.size === 0) return pushes;

  /** The last push of a thread that replay still needs. */
  const neededUntil = new Map<string, number>();
  const until = (id: string) => (deleted.has(id) ? (neededUntil.get(id) ?? 0) : Infinity);
  const editsUntil = new Map<string, number>();
  // Backwards, so a fork's own forks are counted before the thread it came from.
  for (const p of pushes.toReversed()) {
    if (p.kind === "thread_forked" && until(p.threadId) >= p.seq) {
      neededUntil.set(p.fromId, Math.max(neededUntil.get(p.fromId) ?? 0, p.seq));
    } else if (p.kind === "thread_parent") {
      editsUntil.set(p.threadId, until(p.parentId));
    }
  }

  const neededEdit = (p: ThreadPush) => isEdit(p) && p.seq <= (editsUntil.get(p.threadId) ?? 0);
  const withEdits = new Set(pushes.filter(neededEdit).map((p) => p.threadId));
  return pushes.filter((p) => {
    if (p.seq <= until(p.threadId)) return true;
    if (p.kind === "thread_deleted") return until(p.threadId) > 0 || withEdits.has(p.threadId);
    return neededEdit(p) || (p.kind === "thread_parent" && withEdits.has(p.threadId));
  });
}

export function imagesIn(pushes: ThreadPush[]): Set<string> {
  return new Set(
    pushes.flatMap((p) =>
      p.kind === "event" && p.event.type === "message" ? (p.event.images ?? []) : [],
    ),
  );
}
