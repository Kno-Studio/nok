import { type ThreadPush, ThreadPush as ThreadPushSchema } from "@nok/contracts";
import { asc } from "drizzle-orm";
import type { Db } from "./open.ts";
import { threadEvents, threads } from "./schema.ts";

export interface EventStore {
  /** Everything saved, and the number of the last one. */
  load(): { pushes: ThreadPush[]; seq: number };
  append(push: ThreadPush): void;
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
        seq: rows.at(-1)?.seq ?? 0,
      };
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
  };
}
