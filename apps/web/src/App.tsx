import type { Space } from "@nok/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDefaultLayout } from "react-resizable-panels";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { ThreadList } from "@/components/sidebar/ThreadList";
import { RemoveSpaceDialog } from "@/components/spaces/RemoveSpaceDialog";
import { SpaceDialog } from "@/components/spaces/SpaceDialog";
import { ModelChip } from "@/components/thread/ModelChip";
import { NewThread } from "@/components/thread/NewThread";
import { RepoChip } from "@/components/thread/RepoChip";
import { ShortcutHints } from "@/components/thread/ShortcutHints";
import { ThreadHeader } from "@/components/thread/ThreadHeader";
import { ThreadView } from "@/components/thread/ThreadView";
import { WorktreeToggle } from "@/components/thread/WorktreeToggle";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Workbench } from "@/components/workbench/Workbench";
import { DaemonProvider, useDaemon } from "@/hooks/useDaemon";
import { useShortcut } from "@/hooks/useShortcut";
import { changeCount } from "@/lib/thread-store";

const OFFLINE = "Can’t reach the Nok daemon. Run pnpm dev; this page reconnects by itself.";

/** Pane limits in pixels. Sizes are saved per set of open panes. */
const SIDEBAR = { defaultSize: 256, minSize: 208, maxSize: 360 };
const WORKBENCH = { defaultSize: 470, minSize: 360, maxSize: 720 };
const MAIN_MIN = 480;

/** Which space dialog is open: none, a new space, or editing one. */
type SpaceDialogState = { open: false } | { open: true; space?: Space };

function Shell() {
  const daemon = useDaemon();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [workbenchOpen, setWorkbenchOpen] = useState(false);
  const [spaceDialog, setSpaceDialog] = useState<SpaceDialogState>({ open: false });
  const [removing, setRemoving] = useState<Space | null>(null);

  const toggleSidebar = useCallback(() => setSidebarOpen((open) => !open), []);
  const toggleWorkbench = useCallback(() => setWorkbenchOpen((open) => !open), []);
  useShortcut("b", toggleSidebar);
  useShortcut("j", toggleWorkbench);
  const panes = [sidebarOpen && "sidebar", "main", workbenchOpen && "workbench"].filter(
    (id): id is string => typeof id === "string",
  );
  const layout = useDefaultLayout({ id: "nok.shell", panelIds: panes, storage: localStorage });

  const space = daemon.activeSpace;
  const opened = daemon.activeThreadId ? daemon.threads.byId[daemon.activeThreadId] : undefined;
  const threadSpace = daemon.spaces?.find((s) => s.id === opened?.spaceId);
  // A thread whose space was removed (here or in another tab) goes with it.
  const thread = threadSpace ? opened : undefined;
  // The workbench opens by itself when the open thread first has changes.
  const changes = thread ? changeCount(thread) : 0;
  const seenChanges = useRef<string | null>(null);
  useEffect(() => {
    if (!thread || changes === 0 || seenChanges.current === thread.id) return;
    seenChanges.current = thread.id;
    setWorkbenchOpen(true);
  }, [thread, changes]);
  // Paths in tool rows are shown relative to where the thread works (its worktrees, if any).
  const scope = thread?.repos.length
    ? thread.repos.map((r) => ({ name: r.name, path: r.path }))
    : (threadSpace?.repos ?? []);
  const threadList = daemon.threads.order
    .flatMap((id) => daemon.threads.byId[id] ?? [])
    .filter((t) => t.spaceId === space?.id);

  const connected = daemon.status === "connected";
  const agentReady = daemon.agent === null || (daemon.agent.installed && daemon.agent.signedIn);
  const blocker =
    daemon.status === "offline" ? OFFLINE : !agentReady ? (daemon.agent?.message ?? null) : null;
  const canSend = connected && agentReady;
  const editRepos = (s: Space) => setSpaceDialog({ open: true, space: s });
  const repoChip = (s: Space | null | undefined) =>
    s ? <RepoChip space={s} onEditRepos={() => editRepos(s)} /> : undefined;
  const modelChip = (model: string) => (
    <ModelChip
      agent="Claude"
      models={daemon.agent?.models ?? []}
      model={model}
      onChange={daemon.setModel}
    />
  );

  return (
    <ResizablePanelGroup
      orientation="horizontal"
      className="bg-background text-ink"
      defaultLayout={layout.defaultLayout}
      onLayoutChanged={layout.onLayoutChanged}
    >
      {sidebarOpen && (
        <>
          <ResizablePanel id="sidebar" groupResizeBehavior="preserve-pixel-size" {...SIDEBAR}>
            <Sidebar
              spaces={daemon.spaces}
              activeSpaceId={space?.id}
              onSelectSpace={daemon.selectSpace}
              onNewSpace={() => setSpaceDialog({ open: true })}
              onRenameSpace={(s, name) => {
                daemon.updateSpace({ spaceId: s.id, name }).catch(() => {});
              }}
              onEditRepos={editRepos}
              onRemoveSpace={setRemoving}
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
          </ResizablePanel>
          <ResizableHandle />
        </>
      )}
      <ResizablePanel id="main" minSize={MAIN_MIN}>
        <main className="relative flex h-full min-w-0 flex-col">
          <ThreadHeader
            spaceName={(thread ? threadSpace : space)?.name ?? "No space"}
            threadTitle={thread?.title ?? "New thread"}
            workingSince={
              thread?.status === "running" || thread?.status === "waiting"
                ? thread.turnStartedAt
                : null
            }
            waiting={thread?.status === "waiting"}
            committed={thread?.lastCommit?.map((c) => c.sha)}
            workbenchOpen={workbenchOpen}
            onToggleWorkbench={toggleWorkbench}
          />
          <div className="relative flex min-h-0 flex-1">
            <div className="relative min-w-0 flex-1">
              {thread ? (
                <ThreadView
                  thread={thread}
                  repos={scope}
                  repoChip={repoChip(threadSpace)}
                  agentChip={modelChip(thread.model)}
                  notice={blocker ?? daemon.requestError}
                  canSend={canSend}
                  onSend={daemon.sendMessage}
                  onStop={daemon.interrupt}
                  onAnswer={daemon.answerApproval}
                />
              ) : (
                <NewThread
                  notice={blocker ?? daemon.requestError}
                  needsSpace={daemon.spaces !== null && daemon.spaces.length === 0}
                  onAddSpace={() => setSpaceDialog({ open: true })}
                  repoChip={repoChip(space)}
                  agentChip={modelChip(daemon.newThreadModel)}
                  threadModeChip={
                    <WorktreeToggle
                      on={daemon.newThreadMode === "worktree"}
                      onChange={(on) => daemon.setNewThreadMode(on ? "worktree" : "local")}
                    />
                  }
                  onSubmit={canSend && space ? daemon.startThread : undefined}
                />
              )}
            </div>
          </div>
          {!thread && space && <ShortcutHints />}
        </main>
      </ResizablePanel>
      {workbenchOpen && (
        <>
          <ResizableHandle />
          <ResizablePanel id="workbench" groupResizeBehavior="preserve-pixel-size" {...WORKBENCH}>
            <Workbench thread={thread} onCommit={daemon.commit} onDiscard={daemon.discard} />
          </ResizablePanel>
        </>
      )}

      <SpaceDialog
        open={spaceDialog.open}
        space={spaceDialog.open ? spaceDialog.space : undefined}
        onOpenChange={(open) => {
          if (!open) setSpaceDialog({ open: false });
        }}
        inspectRepo={daemon.inspectRepo}
        suggestRepos={daemon.suggestRepos}
        onSave={(name, repoPaths) => {
          const editing = spaceDialog.open ? spaceDialog.space : undefined;
          return editing
            ? daemon.updateSpace({ spaceId: editing.id, name, repoPaths })
            : daemon.createSpace({ name, repoPaths });
        }}
      />
      <RemoveSpaceDialog
        space={removing}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        onRemove={(s) => daemon.removeSpace(s.id)}
      />
    </ResizablePanelGroup>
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
