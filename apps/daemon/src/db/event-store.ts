import { type ThreadPush, ThreadPush as ThreadPushSchema } from "@nok/contracts";
import { asc, eq } from "drizzle-orm";
import type { Db } from "./open.ts";
import { pushNumbers, threadEvents, threads } from "./schema.ts";

export interface EventStore {
  /** Everything saved, and the highest number that may have been used. */
  load(): { pushes: ThreadPush[]; seq: number };
  /** Numbers up to this one won't be given out again, even if nothing is saved under them. */
  reserve(seq: number): void;
  append(push: ThreadPush): void;
  /** Removes these threads for good, except for the pushes numbered in `keep`. */
  erase(threadIds: Iterable<string>, keep: ReadonlySet<number>): void;
}

export function createEventStore(db: Db, now: () => number = Date.now): EventStore {
  const known = new Set<string>();
  return {
    load() {
      for (const row of db.select({ id: threads.id }).from(threads).all()) known.add(row.id);
      const rows = db
        .select({ seq: threadEvents.seq, push: threadEvents.push })
        .from(threadEvents)
        .orderBy(asc(threadEvents.seq))
        .all();
      return {
        // Skips what another version saved and this one doesn't know.
        pushes: rows.flatMap((row) => ThreadPushSchema.safeParse(JSON.parse(row.push)).data ?? []),
        seq: Math.max(rows.at(-1)?.seq ?? 0, db.select().from(pushNumbers).get()?.reserved ?? 0),
      };
    },
    reserve(seq) {
      db.insert(pushNumbers)
        .values({ id: 1, reserved: seq })
        .onConflictDoUpdate({ target: pushNumbers.id, set: { reserved: seq } })
        .run();
    },
    append(push) {
      const at = now();
      db.transaction((tx) => {
        if (!known.has(push.threadId)) {
          tx.insert(threads)
            .values({ id: push.threadId, createdAt: at })
            .onConflictDoNothing()
            .run();
          known.add(push.threadId);
        }
        tx.insert(threadEvents)
          .values({
            seq: push.seq,
            threadId: push.threadId,
            push: JSON.stringify(push),
            createdAt: at,
          })
          .run();
      });
    },
    erase(threadIds, keep) {
      db.transaction((tx) => {
        for (const id of threadIds) {
          // Read from the table: it can hold events this version doesn't know.
          const rows = tx
            .select({ seq: threadEvents.seq })
            .from(threadEvents)
            .where(eq(threadEvents.threadId, id))
            .all();
          const gone = rows.filter((r) => !keep.has(r.seq));
          if (gone.length === rows.length) {
            tx.delete(threads).where(eq(threads.id, id)).run();
            known.delete(id);
            continue;
          }
          for (const { seq } of gone) {
            tx.delete(threadEvents).where(eq(threadEvents.seq, seq)).run();
          }
        }
      });
      // The write-ahead log still has the old pages until it's emptied.
      db.$client.pragma("wal_checkpoint(TRUNCATE)");
    },
  };
}
