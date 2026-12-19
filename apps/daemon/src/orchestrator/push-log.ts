import type { ThreadPush, UnsequencedPush } from "@nok/contracts";

/**
 * Every thread push, numbered and in order, so a client that (re)connects can rebuild its
 * view. Streaming deltas are dropped once their final message arrives. In memory until SQLite.
 */
export function createPushLog() {
  let pushes: ThreadPush[] = [];
  let seq = 0;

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
      pushes.push(stamped);
      return stamped;
    },
    snapshot(): { pushes: ThreadPush[]; seq: number } {
      return { pushes: [...pushes], seq };
    },
  };
}

export type PushLog = ReturnType<typeof createPushLog>;
