import type { ThreadPush, UnsequencedPush } from "@nok/contracts";
import type { EventStore } from "../db/event-store.ts";
import { imagesIn, withoutDeleted } from "./erase.ts";

const isDelta = (p: ThreadPush) => p.kind === "event" && p.event.type === "message_delta";
/** Not saved: deltas end in a final message, and changes are re-read from disk. */
const isTransient = (p: ThreadPush) => isDelta(p) || p.kind === "thread_changes";

/**
 * Every thread push, numbered and in order, so a client that (re)connects can rebuild its
 * view. Streaming deltas are dropped once their final message arrives, and older change lists
 * once a newer one does. With a store, pushes (except deltas and change lists) are saved as
 * they're numbered and loaded back on start. Deleting a thread erases its pushes, and the
 * images only it used.
 */
export function createPushLog(store?: EventStore, removeImages?: (ids: string[]) => void) {
  let { pushes, seq } = store?.load() ?? { pushes: [] as ThreadPush[], seq: 0 };
  const deleted = new Set<string>();

  function eraseDeleted() {
    const kept = withoutDeleted(pushes);
    if (kept.length === pushes.length) return;
    const keep = new Set(kept.map((p) => p.seq));
    const gone = pushes.filter((p) => !keep.has(p.seq));
    const used = imagesIn(kept);
    const images = [...imagesIn(gone)].filter((id) => !used.has(id));
    // Images first: if Nok stops in between, the next start still knows about them.
    if (images.length > 0) removeImages?.(images);
    store?.erase(new Set(gone.map((p) => p.threadId)), keep);
    pushes = kept;
  }

  // Threads deleted by a version that only hid them, or just before Nok stopped.
  eraseDeleted();

  return {
    append(push: UnsequencedPush): ThreadPush {
      const stamped = { ...push, seq: ++seq } as ThreadPush;
      // Something still finishing when its thread was deleted would bring it back.
      if (deleted.has(stamped.threadId)) return stamped;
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
      if (stamped.kind === "thread_deleted") {
        deleted.add(stamped.threadId);
        eraseDeleted();
      }
      return stamped;
    },
    snapshot(): { pushes: ThreadPush[]; seq: number } {
      return { pushes: [...pushes], seq };
    },
  };
}

export type PushLog = ReturnType<typeof createPushLog>;
