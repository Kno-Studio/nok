import { useCallback, useState } from "react";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { ThreadList } from "@/components/sidebar/ThreadList";
import { NewThread } from "@/components/thread/NewThread";
import { ShortcutHints } from "@/components/thread/ShortcutHints";
import { ThreadHeader } from "@/components/thread/ThreadHeader";
import { ThreadView } from "@/components/thread/ThreadView";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Workbench } from "@/components/workbench/Workbench";
import { DaemonProvider, useDaemon } from "@/hooks/useDaemon";
import { useShortcut } from "@/hooks/useShortcut";
import { demoProfiles } from "@/lib/demo";

const OFFLINE = "Can’t reach the Nok daemon. Run pnpm dev; this page reconnects by itself.";

function Shell() {
  const daemon = useDaemon();
  const [profileIndex, setProfileIndex] = useState(0);
  const [activeSpaceId, setActiveSpaceId] = useState(demoProfiles[0]?.spaces[0]?.id);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [workbenchOpen, setWorkbenchOpen] = useState(false);

  const toggleSidebar = useCallback(() => setSidebarOpen((open) => !open), []);
  const toggleWorkbench = useCallback(() => setWorkbenchOpen((open) => !open), []);
  useShortcut("b", toggleSidebar);
  useShortcut("j", toggleWorkbench);

  const activeSpace = demoProfiles
    .flatMap((profile) => profile.spaces)
    .find((space) => space.id === activeSpaceId);
  const thread = daemon.activeThreadId ? daemon.threads.byId[daemon.activeThreadId] : undefined;
  const threadList = daemon.threads.order.flatMap((id) => daemon.threads.byId[id] ?? []);

  const connected = daemon.status === "connected";
  const agentReady = daemon.agent === null || (daemon.agent.installed && daemon.agent.signedIn);
  const blocker =
    daemon.status === "offline" ? OFFLINE : !agentReady ? (daemon.agent?.message ?? null) : null;
  const canSend = connected && agentReady;

  return (
    <div className="flex h-full bg-wash text-ink">
      {sidebarOpen && (
        <Sidebar
          profiles={demoProfiles}
          profileIndex={profileIndex}
          onProfileChange={setProfileIndex}
          activeSpaceId={activeSpaceId}
          onSelectSpace={setActiveSpaceId}
          onNewThread={() => daemon.openThread(null)}
          threads={
            threadList.length > 0 ? (
              <ThreadList
                threads={threadList}
                activeThreadId={daemon.activeThreadId}
                onOpen={daemon.openThread}
              />
            ) : undefined
          }
        />
      )}
      <main className="relative flex min-w-0 flex-[999_1_560px] flex-col">
        <ThreadHeader
          spaceName={activeSpace?.name ?? "No space"}
          threadTitle={thread?.title ?? "New thread"}
          workingSince={
            thread?.status === "running" || thread?.status === "waiting"
              ? thread.turnStartedAt
              : null
          }
          waiting={thread?.status === "waiting"}
          workbenchOpen={workbenchOpen}
          onToggleWorkbench={toggleWorkbench}
        />
        <div className="relative flex min-h-0 flex-1">
          <div className="relative min-w-0 flex-1">
            {thread ? (
              <ThreadView
                thread={thread}
                repoName={daemon.repo?.name}
                repoPath={daemon.repo?.path}
                notice={blocker ?? daemon.requestError}
                canSend={canSend}
                onSend={daemon.sendMessage}
                onStop={daemon.interrupt}
                onAnswer={daemon.answerApproval}
              />
            ) : (
              <NewThread
                notice={blocker ?? daemon.requestError}
                repoLabel={daemon.repo?.name ?? "No repo"}
                onSubmit={canSend ? daemon.startThread : undefined}
              />
            )}
          </div>
          {workbenchOpen && <Workbench />}
        </div>
        {!thread && <ShortcutHints />}
      </main>
    </div>
  );
}

export function App() {
  return (
    <DaemonProvider>
      <TooltipProvider delay={400}>
        <Shell />
      </TooltipProvider>
    </DaemonProvider>
  );
}
