import { type ThreadPush, ThreadPush as ThreadPushSchema } from "@nok/contracts";
import { asc } from "drizzle-orm";
import type { Db } from "./open.ts";
import { threadEvents, threads } from "./schema.ts";

export interface EventStore {
  load(): ThreadPush[];
  append(push: ThreadPush): void;
}

export function createEventStore(db: Db, now: () => number = Date.now): EventStore {
  const known = new Set<string>();
  return {
    load() {
      for (const row of db.select({ id: threads.id }).from(threads).all()) known.add(row.id);
      return db
        .select({ push: threadEvents.push })
        .from(threadEvents)
        .orderBy(asc(threadEvents.seq))
        .all()
        .map((row) => ThreadPushSchema.parse(JSON.parse(row.push)));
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
