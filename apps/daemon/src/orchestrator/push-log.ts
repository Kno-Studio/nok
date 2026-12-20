import type { ThreadPush, UnsequencedPush } from "@nok/contracts";
import type { EventStore } from "../db/event-store.ts";

const isDelta = (p: ThreadPush) => p.kind === "event" && p.event.type === "message_delta";
/** Not saved: deltas end in a final message, and changes are re-read from disk. */
const isTransient = (p: ThreadPush) => isDelta(p) || p.kind === "thread_changes";

/**
 * Every thread push, numbered and in order, so a client that (re)connects can rebuild its
 * view. Streaming deltas are dropped once their final message arrives, and older change lists
 * once a newer one does. With a store, pushes (except deltas and change lists) are saved as
 * they're numbered and loaded back on start.
 */
export function createPushLog(store?: EventStore) {
  let pushes: ThreadPush[] = store?.load() ?? [];
  let seq = pushes.at(-1)?.seq ?? 0;

  return {
    /** Numbers the push, keeps it, and returns it ready to broadcast. */
    append(push: UnsequencedPush): ThreadPush {
      const stamped = { ...push, seq: ++seq } as ThreadPush;
      if (stamped.kind === "event" && stamped.event.type === "message") {
        const id = stamped.event.messageId;
        pushes = pushes.filter(
          (p) =>
            !(p.kind === "event" && p.event.type === "message_delta" && p.event.messageId === id),
        );
      }
      if (stamped.kind === "thread_changes") {
        // Only the latest change list per thread matters.
        pushes = pushes.filter(
          (p) => !(p.kind === "thread_changes" && p.threadId === stamped.threadId),
        );
      }
      if (store && !isTransient(stamped)) store.append(stamped);
      pushes.push(stamped);
      return stamped;
    },
    snapshot(): { pushes: ThreadPush[]; seq: number } {
      return { pushes: [...pushes], seq };
    },
  };
}

export type PushLog = ReturnType<typeof createPushLog>;
