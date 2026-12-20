import { activeSpace } from "@nok/client-runtime";
import { Skeleton } from "@nok/ui/components/skeleton";
import { useRef } from "react";
import { SettingsView } from "@/components/settings/SettingsView";
import { SetupScreen } from "@/components/setup/SetupScreen";
import { NewThread } from "@/components/thread/NewThread";
import { ThreadHeader } from "@/components/thread/ThreadHeader";
import { ThreadView } from "@/components/thread/ThreadView";
import { isReady } from "@/lib/agents";
import { useNok } from "@/state/session";
import { useUi } from "@/state/ui";

const OFFLINE = "Can’t reach the Nok daemon. Run pnpm dev; this page reconnects by itself.";
const RECONNECTING = "Reconnecting to the Nok daemon…";

export function MainPane() {
  const view = useUi((s) => s.view);
  const status = useNok((s) => s.status);
  const agents = useNok((s) => s.agents);
  const newAgent = useNok((s) => s.newThreadAgent);
  const spaces = useNok((s) => s.spaces);
  const space = useNok(activeSpace);
  const requestError = useNok((s) => s.requestError);
  const opened = useNok((s) => (s.activeThreadId ? s.threads.byId[s.activeThreadId] : undefined));
  const everConnected = useRef(false);
  if (status === "connected") everConnected.current = true;

  // A thread whose space was removed (here or in another tab) goes with it.
  const threadSpace = spaces?.find((s) => s.id === opened?.spaceId);
  const thread = threadSpace ? opened : undefined;

  // The agent that runs the next turn: the thread's, or the one picked for a new thread.
  const agent = agents ? agents[thread?.agent ?? newAgent] : null;
  const agentReady = agent === null || isReady(agent);
  const blocker =
    status === "offline"
      ? OFFLINE
      : status === "connecting" && everConnected.current
        ? RECONNECTING
        : !agentReady
          ? (agent?.message ?? null)
          : null;
  const notice = blocker ?? requestError;
  const canSend = status === "connected" && agentReady;

  const title =
    view === "setup" ? "Setup" : view === "settings" ? "Settings" : (thread?.title ?? "New thread");
  const place = view === "thread" ? ((thread ? threadSpace : space)?.name ?? "Nok") : "Nok";

  return (
    <main className="flex h-full min-w-0 flex-col">
      <ThreadHeader place={place} title={title} />
      <div className="relative min-h-0 flex-1">
        {view === "setup" ? (
          <SetupScreen />
        ) : view === "settings" ? (
          <SettingsView />
        ) : spaces === null && status !== "offline" ? (
          <div role="status" aria-busy="true" aria-label="Loading" className="px-8 pt-[18vh]">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
              <Skeleton className="h-6 w-80" />
              <Skeleton className="h-24 w-full rounded-panel" />
            </div>
          </div>
        ) : thread && threadSpace ? (
          <ThreadView thread={thread} space={threadSpace} notice={notice} canSend={canSend} />
        ) : (
          <NewThread space={space} notice={notice} canSend={canSend} />
        )}
      </div>
    </main>
  );
}
