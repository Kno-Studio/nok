import type { ThreadPush } from "@nok/contracts";
import { createEventStore } from "../../src/db/event-store.ts";
import { openDb } from "../../src/db/open.ts";
import { createPushLog, type PushLog } from "../../src/orchestrator/push-log.ts";

/** What a daemon would find on its next start, had it saved these pushes. */
export function historyOf(pushes: ThreadPush[]): PushLog {
  const store = createEventStore(openDb(":memory:"));
  for (const push of pushes) store.append(push);
  return createPushLog(store);
}

/** Everything a log would send about its threads, in order. */
export function pushesIn(log: PushLog): ThreadPush[] {
  const pushes = log.list().threads.flatMap((t) => log.thread(t.id).pushes);
  return [...new Map(pushes.map((p) => [p.seq, p])).values()].sort((a, b) => a.seq - b.seq);
}
