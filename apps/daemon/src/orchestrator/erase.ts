import type { ThreadPush } from "@nok/contracts";
import type { ThreadRow } from "../db/event-store.ts";

const isEdit = (p: ThreadPush) => p.kind === "event" && p.event.type === "file_edit";

/**
 * What's kept of deleted threads' pushes. Two things outlive a deleted thread, because other
 * threads are built from them: what a fork was copied from, until the fork goes too, and the
 * paths a sub-thread edited, which count as its parent's.
 */
export function keptOfDeleted(pushes: ThreadPush[], threads: Iterable<ThreadRow>): ThreadPush[] {
  const rows = [...threads];
  const deleted = new Set(rows.flatMap((r) => (r.deleted ? r.id : [])));
  /** The last push of a thread that others still need. */
  const neededUntil = new Map<string, number>();
  const until = (id: string) => (deleted.has(id) ? (neededUntil.get(id) ?? 0) : Infinity);
  // Newest first, so a fork's own forks are counted before the thread it came from.
  const forks = rows.sort((a, b) => (b.forkedAt ?? 0) - (a.forkedAt ?? 0));
  for (const { id, forkedFrom, forkedAt } of forks) {
    if (!forkedFrom || !forkedAt || until(id) < forkedAt) continue;
    neededUntil.set(forkedFrom, Math.max(neededUntil.get(forkedFrom) ?? 0, forkedAt));
  }
  const editsUntil = new Map(rows.map((r) => [r.id, r.parentId ? until(r.parentId) : 0]));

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
