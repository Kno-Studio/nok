import {
  applyPush,
  emptyThreads,
  headOf,
  mergeUsage,
  readThread,
  replay,
  type ThreadsState,
} from "@nok/client-runtime";
import type { RpcResult, ThreadPush, UnsequencedPush } from "@nok/contracts";
import type { EventStore, SavedThreads, ThreadRow } from "../db/event-store.ts";
import { rpcError } from "../rpc-error.ts";
import { imagesIn, keptOfDeleted } from "./erase.ts";
import type { ThreadHistory } from "./history.ts";

const isDelta = (p: UnsequencedPush) => p.kind === "event" && p.event.type === "message_delta";
/** Not saved: deltas end in a final message, and changes are re-read from disk. */
const isTransient = (p: UnsequencedPush) => isDelta(p) || p.kind === "thread_changes";

/** Reserved together, so most pushes cost no extra write. */
const RESERVE = 1_000;

/** The sessions a push adds to its thread. */
function sessionIn(push: ThreadPush): string | undefined {
  if (push.kind === "thread_resumed") return push.sessionId;
  if (push.kind === "event" && push.event.type === "session_started") return push.event.sessionId;
  return undefined;
}

/** A thread's row after one more push, still with the head it had. */
function nextRow(
  row: ThreadRow | undefined,
  push: ThreadPush,
  source: ThreadRow | undefined,
): ThreadRow {
  const { kind, seq, threadId: id } = push;
  const before: ThreadRow = row ?? {
    id,
    seq,
    firstSeq: seq,
    parentId: null,
    forkedFrom: null,
    forkedAt: null,
    deleted: false,
    sessions: [],
    head: null,
  };
  const session = sessionIn(push);
  return {
    ...before,
    seq,
    ...(kind === "thread_parent" && { parentId: push.parentId }),
    ...(kind === "thread_forked" && {
      forkedFrom: push.fromId,
      forkedAt: seq,
      // It goes on from one of these, which outlives the source's own row.
      sessions: source?.sessions ?? [],
    }),
    ...(kind === "thread_deleted" && { deleted: true }),
    ...(session &&
      !before.sessions.includes(session) && { sessions: [...before.sessions, session] }),
  };
}

/**
 * Numbers every thread push, saves it, and answers with what a client needs to show the threads:
 * the list first, and one thread's pushes once it's opened. A thread's events are only read when
 * it's opened or something happens in it. Deltas and change lists aren't saved; the ones a
 * client still needs are kept in memory. Deleting a thread erases it, and the images only it used.
 */
export function createPushLog(store: EventStore, removeImages?: (ids: string[]) => void) {
  const saved = store.load();
  let { seq } = saved;
  let reserved = seq;
  const rows = new Map(saved.rows.map((row) => [row.id, row]));
  const deleted = new Set(saved.rows.flatMap((row) => (row.deleted ? row.id : [])));
  /** Threads something happened in since the start; the others are only in `rows`. */
  let live: ThreadsState = { ...emptyThreads, usage: saved.usage };
  let transient: ThreadPush[] = [];

  function nextSeq() {
    seq++;
    if (seq > reserved) {
      reserved = seq + RESERVE - 1;
      store.reserve(reserved);
    }
    return seq;
  }

  /** The thread, then what it was forked from, each with the push where the copy was made. */
  function sources(threadId: string): { id: string; before: number }[] {
    const chain = [{ id: threadId, before: Infinity }];
    let row = rows.get(threadId);
    while (row?.forkedFrom && row.forkedAt) {
      chain.push({ id: row.forkedFrom, before: row.forkedAt });
      row = rows.get(row.forkedFrom);
    }
    return chain;
  }

  function read(parts: { id: string; before: number }[]): ThreadPush[] {
    const before = new Map(parts.map((p) => [p.id, p.before]));
    return store
      .events(parts.map((p) => p.id))
      .filter((p) => p.seq < (before.get(p.threadId) ?? 0));
  }

  function wake(threadId: string) {
    if (live.byId[threadId] || !rows.has(threadId) || deleted.has(threadId)) return;
    const thread = readThread(read(sources(threadId)), threadId);
    if (thread) live = { ...live, byId: { ...live.byId, [threadId]: thread } };
  }

  /** Erases threads just marked as deleted, and what was only kept for them. */
  function erase(threadIds: string[]) {
    const affected = new Set(threadIds);
    // The set grows while it's walked.
    for (const id of affected) {
      const from = rows.get(id)?.forkedFrom;
      if (from && deleted.has(from)) affected.add(from);
      for (const row of rows.values()) {
        if (row.deleted && row.parentId === id) affected.add(row.id);
      }
    }
    const pushes = store.events(affected);
    const kept = keptOfDeleted(pushes, rows.values());
    const keep = new Set(kept.map((p) => p.seq));
    const used = imagesIn(kept);
    const images = [...imagesIn(pushes.filter((p) => !keep.has(p.seq)))].filter(
      (image) => !used.has(image) && !store.mentions(image, [...affected]),
    );
    // Images first: if Nok stops in between, the next start still knows about them.
    if (images.length > 0) removeImages?.(images);
    store.erase(affected, keep);
    for (const id of affected) {
      const last = kept.findLast((p) => p.threadId === id);
      const row = rows.get(id);
      if (!last || !row) {
        rows.delete(id);
        continue;
      }
      const left = { ...row, seq: last.seq, head: null };
      rows.set(id, left);
      store.saveRows([left]);
    }
  }

  /** Works out the rows that are missing or behind; on the first start, all of them. */
  function catchUp(stale: SavedThreads["stale"]) {
    for (const { id } of stale) rows.delete(id);
    const firstTime = Object.keys(live.usage).length === 0;
    const reports: { seq: number; usage: ThreadsState["usage"] }[] = [];
    // Oldest first, so a fork finds its source's row.
    const caughtUp = stale
      .sort((a, b) => a.firstSeq - b.firstSeq)
      .map(({ id, firstSeq, seq: last }): ThreadRow => {
        const own = store.events([id]);
        let row: ThreadRow | undefined;
        for (const push of own) {
          const source = push.kind === "thread_forked" ? rows.get(push.fromId) : undefined;
          row = nextRow(row, push, source);
        }
        if (row) rows.set(id, row);
        const state = replay(row?.forkedFrom ? read(sources(id)) : own);
        reports.push({ seq: last, usage: state.usage });
        const thread = state.byId[id];
        return {
          parentId: null,
          forkedFrom: null,
          forkedAt: null,
          deleted: false,
          sessions: [],
          ...row,
          id,
          firstSeq,
          seq: last,
          head: thread ? headOf(thread) : null,
        };
      });
    for (const row of caughtUp) rows.set(row.id, row);
    store.saveRows(caughtUp);
    if (firstTime) {
      const usage = reports
        .sort((a, b) => a.seq - b.seq)
        .reduce((all, r) => mergeUsage(all, r.usage), {} as ThreadsState["usage"]);
      live = { ...live, usage };
      store.saveUsage(usage);
    }
    const gone = caughtUp.flatMap((row) => (row.deleted ? row.id : []));
    for (const id of gone) deleted.add(id);
    // Deleted by a version that only hid them, or just before Nok stopped.
    if (gone.length > 0) erase(gone);
  }

  if (saved.stale.length > 0) catchUp(saved.stale);

  return {
    /** Null when its thread was just deleted: something finishing late would bring it back. */
    append(push: UnsequencedPush): ThreadPush | null {
      const { threadId } = push;
      if (deleted.has(threadId)) return null;
      const stamped = { ...push, seq: nextSeq() } as ThreadPush;
      if (isTransient(stamped)) {
        // Only the latest change list per thread matters.
        if (stamped.kind === "thread_changes") {
          transient = transient.filter((p) => isDelta(p) || p.threadId !== threadId);
        }
        transient.push(stamped);
        return stamped;
      }
      if (stamped.kind === "event" && stamped.event.type === "message") {
        const { messageId } = stamped.event;
        transient = transient.filter(
          (p) =>
            p.kind !== "event" ||
            p.event.type !== "message_delta" ||
            p.event.messageId !== messageId,
        );
      }
      const from = stamped.kind === "thread_forked" ? stamped.fromId : undefined;
      if (from) wake(from);
      wake(threadId);
      const { usage } = live;
      live = applyPush(live, stamped, threadId);
      const row = nextRow(rows.get(threadId), stamped, from ? rows.get(from) : undefined);
      const thread = live.byId[threadId];
      rows.set(threadId, row);
      store.append(stamped);
      if (live.usage !== usage) store.saveUsage(live.usage);
      // Not for every event: a turn ends with a status, and a crash before that is caught up.
      if (stamped.kind !== "event") {
        store.saveRows([{ ...row, head: thread ? headOf(thread) : null }]);
      }
      if (stamped.kind === "thread_deleted") {
        deleted.add(threadId);
        transient = transient.filter((p) => p.threadId !== threadId);
        erase([threadId]);
      }
      return stamped;
    },
    /** Every thread, newest first, without transcripts. */
    list(): RpcResult<"threads.list"> {
      const threads = [...rows.values()]
        .sort((a, b) => b.firstSeq - a.firstSeq)
        .flatMap((row) => {
          if (row.deleted) return [];
          const thread = live.byId[row.id];
          return (thread ? headOf(thread) : row.head) ?? [];
        });
      return { threads, usage: live.usage as RpcResult<"threads.list">["usage"], seq };
    },
    /** Everything one thread is rebuilt from, including what isn't saved. */
    thread(threadId: string): RpcResult<"thread.events"> {
      if (!rows.has(threadId) || deleted.has(threadId)) {
        throw rpcError("not_found", `No thread ${threadId}.`);
      }
      const unsaved = transient.filter((p) => p.threadId === threadId);
      const pushes = [...read(sources(threadId)), ...unsaved].sort((a, b) => a.seq - b.seq);
      return { pushes, seq };
    },
    threads() {
      return [...rows.values()].flatMap(({ id, deleted: gone, head }) => {
        const now = live.byId[id] ?? head;
        return gone || !now ? [] : [{ ...now, id }];
      });
    },
    /** The thread's whole family: a main thread with its sub-threads, and what it's a fork of. */
    family(threadId: string): ThreadPush[] {
      const row = rows.get(threadId);
      if (!row || row.deleted) return [];
      const main = sources(row.parentId ?? threadId);
      const children = [...rows.values()].flatMap(({ id, parentId }) => {
        const parent = main.find((m) => m.id === parentId);
        return parent ? [{ id, before: parent.before }] : [];
      });
      return read([...main, ...children]);
    },
    hasSession: (sessionId: string) =>
      [...rows.values()].some((row) => !row.deleted && row.sessions.includes(sessionId)),
  } satisfies ThreadHistory & Record<string, unknown>;
}

export type PushLog = ReturnType<typeof createPushLog>;
