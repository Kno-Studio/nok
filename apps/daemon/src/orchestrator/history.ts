import type { ThreadHead, ThreadPush } from "@nok/contracts";

/** The threads from earlier runs, read one family at a time. */
export interface ThreadHistory {
  threads(): Pick<ThreadHead, "id" | "spaceId" | "status" | "scheduled">[];
  /** In order, everything a thread is rebuilt from. Empty when there's no such thread. */
  family(threadId: string): ThreadPush[];
  hasSession(sessionId: string): boolean;
}
