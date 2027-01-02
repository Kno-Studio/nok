import {
  type AgentId,
  LimitWindow,
  ThreadHead,
  type ThreadPush,
  ThreadPush as ThreadPushSchema,
} from "@nok/contracts";
import { and, asc, eq, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./open.ts";
import { planUsage, pushNumbers, threadEvents, threadHeads, threads } from "./schema.ts";

/** What's known about a thread without reading its events; see `threadHeads`. */
export interface ThreadRow {
  id: string;
  /** Its last push. */
  seq: number;
  firstSeq: number;
  parentId: string | null;
  forkedFrom: string | null;
  forkedAt: number | null;
  deleted: boolean;
  sessions: string[];
  head: ThreadHead | null;
}

export type PlanUsage = Partial<Record<AgentId, LimitWindow[]>>;

export interface SavedThreads {
  rows: ThreadRow[];
  /** Threads whose row is missing or behind their events, with their first and last push. */
  stale: { id: string; firstSeq: number; seq: number }[];
  usage: PlanUsage;
  /** The highest number that may have been used. */
  seq: number;
}

export interface EventStore {
  load(): SavedThreads;
  /** Everything saved for these threads, in order. */
  events(threadIds: Iterable<string>): ThreadPush[];
  /** Numbers up to this one won't be given out again, even if nothing is saved under them. */
  reserve(seq: number): void;
  append(push: ThreadPush): void;
  saveRows(rows: ThreadRow[]): void;
  saveUsage(usage: PlanUsage): void;
  /** Removes these threads for good, except for the pushes numbered in `keep`. */
  erase(threadIds: Iterable<string>, keep: ReadonlySet<number>): void;
  /** Is this text in an event of any other thread? */
  mentions(text: string, except: string[]): boolean;
}

const Sessions = z.array(z.string());
const Windows = z.array(LimitWindow);

/** Undefined when another version wrote something this one can't read. */
function parse<T>(schema: z.ZodType<T>, json: string): T | undefined {
  return schema.safeParse(JSON.parse(json)).data;
}

export function createEventStore(db: Db, now: () => number = Date.now): EventStore {
  const known = new Set<string>();

  function readRow(saved: typeof threadHeads.$inferSelect): ThreadRow | undefined {
    const { threadId, head: headJson, sessions: sessionsJson, ...rest } = saved;
    const sessions = parse(Sessions, sessionsJson);
    const head = headJson === null ? null : parse(ThreadHead, headJson);
    return sessions && head !== undefined ? { ...rest, id: threadId, sessions, head } : undefined;
  }

  return {
    load() {
      // Both ends of each thread come straight from the index, however many events there are.
      const ends = db.$client
        .prepare(
          `SELECT id,
            (SELECT min(seq) FROM thread_events WHERE thread_id = threads.id) AS firstSeq,
            (SELECT max(seq) FROM thread_events WHERE thread_id = threads.id) AS seq
          FROM threads`,
        )
        .all() as { id: string; firstSeq: number | null; seq: number | null }[];
      for (const { id } of ends) known.add(id);
      const saved = new Map(
        db
          .select()
          .from(threadHeads)
          .all()
          .flatMap((row) => {
            const read = readRow(row);
            return read ? [[read.id, read]] : [];
          }),
      );
      const rows: ThreadRow[] = [];
      const stale: SavedThreads["stale"] = [];
      for (const { id, firstSeq, seq } of ends) {
        if (firstSeq === null || seq === null) continue;
        const row = saved.get(id);
        if (row?.seq === seq) rows.push(row);
        else stale.push({ id, firstSeq, seq });
      }
      const last = db
        .select({ seq: sql<number | null>`max(${threadEvents.seq})` })
        .from(threadEvents)
        .get();
      const usage: PlanUsage = {};
      for (const { agent, windows } of db.select().from(planUsage).all()) {
        usage[agent] = parse(Windows, windows) ?? [];
      }
      const reserved = db.select().from(pushNumbers).get()?.reserved ?? 0;
      return { rows, stale, usage, seq: Math.max(last?.seq ?? 0, reserved) };
    },
    events(threadIds) {
      const found: { seq: number; push: string }[] = [];
      for (const id of threadIds) {
        const rows = db
          .select({ seq: threadEvents.seq, push: threadEvents.push })
          .from(threadEvents)
          .where(eq(threadEvents.threadId, id))
          .orderBy(asc(threadEvents.seq))
          .all();
        for (const row of rows) found.push(row);
      }
      return (
        found
          .sort((a, b) => a.seq - b.seq)
          // Skips what another version saved and this one doesn't know.
          .flatMap((row) => parse(ThreadPushSchema, row.push) ?? [])
      );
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
    saveRows(rows) {
      db.transaction((tx) => {
        for (const { id, sessions, head, ...rest } of rows) {
          const values = {
            ...rest,
            sessions: JSON.stringify(sessions),
            head: head && JSON.stringify(head),
          };
          tx.insert(threadHeads)
            .values({ threadId: id, ...values })
            .onConflictDoUpdate({ target: threadHeads.threadId, set: values })
            .run();
        }
      });
    },
    saveUsage(usage) {
      db.transaction((tx) => {
        for (const [agent, reported] of Object.entries(usage)) {
          const windows = JSON.stringify(reported);
          tx.insert(planUsage)
            .values({ agent, windows })
            .onConflictDoUpdate({ target: planUsage.agent, set: { windows } })
            .run();
        }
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
    mentions(text, except) {
      return (
        db
          .select({ seq: threadEvents.seq })
          .from(threadEvents)
          .where(
            and(
              notInArray(threadEvents.threadId, except),
              sql`instr(${threadEvents.push}, ${text}) > 0`,
            ),
          )
          .limit(1)
          .get() !== undefined
      );
    },
  };
}
