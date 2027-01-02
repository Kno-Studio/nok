import { activeSpace, emptyThreads } from "@nok/client-runtime";
import { useRef } from "react";
import type { Blocked } from "@/components/thread/BlockedNotice";
import { NewThread } from "@/components/thread/NewThread";
import { ThreadHeader } from "@/components/thread/ThreadHeader";
import { NewThreadSkeleton, ThreadSkeleton } from "@/components/thread/ThreadSkeleton";
import { ThreadView } from "@/components/thread/ThreadView";
import { isReady } from "@/lib/agents";
import { useNok } from "@/state/session";

const OFFLINE = "Can’t reach the Nok daemon. Run pnpm dev; this page reconnects by itself.";
const RECONNECTING = "Reconnecting to the Nok daemon…";

export function MainPane() {
  const status = useNok((s) => s.status);
  const agents = useNok((s) => s.agents);
  const newAgent = useNok((s) => s.newThreadAgent);
  const spaces = useNok((s) => s.spaces);
  const space = useNok(activeSpace);
  const requestError = useNok((s) => s.requestError);
  const opened = useNok((s) => (s.activeThreadId ? s.threads.byId[s.activeThreadId] : undefined));
  // Reopening the last thread after a reload: it's known by id before the threads arrive.
  const reopening = useNok((s) => s.activeThreadId !== null && s.threads === emptyThreads);
  const everConnected = useRef(false);
  if (status === "connected") everConnected.current = true;

  // A thread whose space was removed (here or in another tab) goes with it.
  const threadSpace = spaces?.find((s) => s.id === opened?.spaceId);
  const thread = threadSpace ? opened : undefined;

  // The agent that runs the next turn: the thread's, or the one picked for a new thread.
  const agentId = thread?.agent ?? newAgent;
  const agent = agents?.[agentId] ?? null;
  const agentReady = agent === null || isReady(agent);
  const blocker =
    status === "offline"
      ? OFFLINE
      : status === "connecting" && everConnected.current
        ? RECONNECTING
        : null;
  const text = blocker ?? (agentReady ? null : agent.message) ?? requestError;
  const notice: Blocked | null = text
    ? { text, agent: blocker || agentReady ? undefined : { id: agentId, status: agent } }
    : null;
  const canSend = status === "connected" && agentReady;

  const parent = useNok((s) => s.threads.byId[thread?.parent?.id ?? ""]);
  const title = thread?.title ?? (reopening ? "" : "New thread");
  const place = (thread ? threadSpace : space)?.name ?? "Nok";

  return (
    <main className="flex h-full min-w-0 flex-col">
      <ThreadHeader place={place} parent={parent} title={title} agent={thread?.agent ?? newAgent} />
      <div className="relative min-h-0 flex-1">
        {(spaces === null || reopening) && status !== "offline" ? (
          reopening ? (
            <ThreadSkeleton />
          ) : (
            <NewThreadSkeleton />
          )
        ) : thread?.loadedTo === null ? (
          <ThreadSkeleton />
        ) : thread && threadSpace ? (
          <ThreadView thread={thread} space={threadSpace} notice={notice} canSend={canSend} />
        ) : (
          <NewThread space={space} notice={notice} canSend={canSend} />
        )}
      </div>
    </main>
  );
}
