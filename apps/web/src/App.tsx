import type { AgentSession, Space } from "@nok/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDefaultLayout } from "react-resizable-panels";
import {
  type ConfirmCopy,
  ConfirmDialog,
  DELETE_COPY,
  DISCARD_COPY,
} from "@/components/ConfirmDialog";
import { SetupScreen } from "@/components/SetupScreen";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { ThreadList } from "@/components/sidebar/ThreadList";
import { RemoveSpaceDialog } from "@/components/spaces/RemoveSpaceDialog";
import { SpaceDialog } from "@/components/spaces/SpaceDialog";
import { LimitNotice } from "@/components/thread/LimitNotice";
import { ModelChip } from "@/components/thread/ModelChip";
import { NewThread } from "@/components/thread/NewThread";
import { PickUp, ResumeChip } from "@/components/thread/PickUp";
import { planProgress } from "@/components/thread/PlanBlock";
import { RepoChip } from "@/components/thread/RepoChip";
import { ShortcutHints } from "@/components/thread/ShortcutHints";
import { ThreadHeader } from "@/components/thread/ThreadHeader";
import { ThreadView } from "@/components/thread/ThreadView";
import { WorktreeToggle } from "@/components/thread/WorktreeToggle";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Workbench } from "@/components/workbench/Workbench";
import { useAttention } from "@/hooks/useAttention";
import { DaemonProvider, useDaemon } from "@/hooks/useDaemon";
import { useShortcut } from "@/hooks/useShortcut";
import { changeCount } from "@/lib/thread-store";

const OFFLINE = "Can’t reach the Nok daemon. Run pnpm dev; this page reconnects by itself.";
const RECONNECTING = "Reconnecting to the Nok daemon…";
const SETUP_KEY = "nok.setup";
const RESUME_PROMPT = "Continue.";

const SIDEBAR = { defaultSize: 256, minSize: 208, maxSize: 360 };
const WORKBENCH = { defaultSize: 470, minSize: 360, maxSize: 720 };
const MAIN_MIN = 480;

type SpaceDialogState = { open: false } | { open: true; space?: Space };

function Shell() {
  const daemon = useDaemon();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [workbenchOpen, setWorkbenchOpen] = useState(false);
  const [spaceDialog, setSpaceDialog] = useState<SpaceDialogState>({ open: false });
  const [removing, setRemoving] = useState<Space | null>(null);
  const [setupOpen, setSetupOpen] = useState(() => !localStorage.getItem(SETUP_KEY));
  const [history, setHistory] = useState<{ sessions: number; projects: number } | null>(null);
  const [sessions, setSessions] = useState<AgentSession[]>([]);
  const [resume, setResume] = useState<AgentSession | null>(null);
  const [confirm, setConfirm] = useState<{ copy: ConfirmCopy; run: () => void } | null>(null);
  const everConnected = useRef(false);

  const toggleSidebar = useCallback(() => setSidebarOpen((open) => !open), []);
  const toggleWorkbench = useCallback(() => setWorkbenchOpen((open) => !open), []);
  useShortcut("b", toggleSidebar);
  useShortcut("j", toggleWorkbench);
  const newThread = useCallback(() => {
    setSetupOpen(false);
    daemon.openThread(null);
  }, [daemon.openThread]);
  useShortcut("n", newThread);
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
  if (connected) everConnected.current = true;
  const { request } = daemon;

  useEffect(() => {
    if (!connected || !setupOpen) return;
    request("history.summary", {}).then(setHistory, () => setHistory({ sessions: 0, projects: 0 }));
  }, [connected, setupOpen, request]);

  const spaceId = space?.id;
  useEffect(() => {
    setResume(null);
    setSessions([]);
    if (!connected || !spaceId || thread) return;
    request("history.sessions", { spaceId }).then(
      (r) => setSessions(r.sessions),
      () => {},
    );
  }, [connected, spaceId, thread, request]);

  const running = thread?.status === "running" || thread?.status === "waiting";
  useEffect(() => {
    if (!running) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("[role=dialog]"))
        return;
      daemon.interrupt();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [running, daemon.interrupt]);

  useAttention(
    daemon.threads.order.filter((id) => daemon.threads.byId[id]?.status === "waiting").length,
  );

  const plan = daemon.agent?.plan ?? "Claude";
  const usage = daemon.threads.usage;
  const filesFor = (s: Space | null | undefined) =>
    s ? () => request("repo.files", { spaceId: s.id }).then((r) => r.files) : undefined;
  const closeSetup = () => {
    localStorage.setItem(SETUP_KEY, "done");
    setSetupOpen(false);
  };
  const agentReady = daemon.agent === null || (daemon.agent.installed && daemon.agent.signedIn);
  const blocker =
    daemon.status === "offline"
      ? OFFLINE
      : daemon.status === "connecting" && everConnected.current
        ? RECONNECTING
        : !agentReady
          ? (daemon.agent?.message ?? null)
          : null;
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
              onNewThread={newThread}
              onSetup={() => setSetupOpen(true)}
              threads={
                threadList.length > 0 ? (
                  <ThreadList
                    threads={threadList}
                    activeThreadId={daemon.activeThreadId}
                    onOpen={(id) => {
                      setSetupOpen(false);
                      daemon.openThread(id);
                    }}
                    onRename={(threadId, title) =>
                      daemon.run(request("thread.rename", { threadId, title }))
                    }
                    onDiscard={(threadId) =>
                      setConfirm({
                        copy: DISCARD_COPY,
                        run: () => daemon.run(request("thread.discard", { threadId })),
                      })
                    }
                    onDelete={(threadId) =>
                      setConfirm({
                        copy: DELETE_COPY,
                        run: () => daemon.run(request("thread.delete", { threadId })),
                      })
                    }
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
            threadTitle={setupOpen ? "Setup" : (thread?.title ?? "New thread")}
            usage={
              usage?.usedPercent != null
                ? { plan, percentLeft: 100 - usage.usedPercent }
                : undefined
            }
            step={planProgress(thread?.plan ?? null)}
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
              {setupOpen ? (
                <SetupScreen
                  agent={daemon.agent}
                  history={history}
                  hasSpaces={(daemon.spaces?.length ?? 0) > 0}
                  onContinue={() => {
                    closeSetup();
                    if (daemon.spaces?.length === 0) setSpaceDialog({ open: true });
                  }}
                  onSkip={closeSetup}
                />
              ) : daemon.spaces === null && daemon.status !== "offline" ? (
                <div
                  role="status"
                  aria-busy="true"
                  aria-label="Loading"
                  className="flex h-full justify-center px-10 pt-16"
                >
                  <div className="flex w-full max-w-3xl animate-pulse flex-col gap-3">
                    <div className="h-4 w-40 rounded-control bg-track" />
                    <div className="h-8 w-80 rounded-control bg-track" />
                    <div className="mt-4 h-24 w-full rounded-composer bg-track" />
                  </div>
                </div>
              ) : thread ? (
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
                  files={filesFor(threadSpace)}
                  multiRepo={(threadSpace?.repos.length ?? 0) > 1}
                  limitNotice={
                    thread.status === "paused" ? (
                      <LimitNotice
                        plan={plan}
                        limit={thread.limit}
                        scheduled={thread.scheduled}
                        onResumeAt={(at) =>
                          daemon.run(
                            request("thread.schedule", {
                              threadId: thread.id,
                              prompt: RESUME_PROMPT,
                              at,
                            }),
                          )
                        }
                        onStop={() =>
                          daemon.run(request("thread.unschedule", { threadId: thread.id }))
                        }
                      />
                    ) : undefined
                  }
                />
              ) : (
                <NewThread
                  notice={blocker ?? daemon.requestError}
                  needsSpace={daemon.spaces !== null && daemon.spaces.length === 0}
                  onAddSpace={() => setSpaceDialog({ open: true })}
                  repoChip={repoChip(space)}
                  agentChip={modelChip(daemon.newThreadModel)}
                  threadModeChip={
                    resume ? undefined : (
                      <WorktreeToggle
                        on={daemon.newThreadMode === "worktree"}
                        onChange={(on) => daemon.setNewThreadMode(on ? "worktree" : "local")}
                      />
                    )
                  }
                  onSubmit={
                    canSend && space
                      ? (text) => {
                          daemon.startThread(
                            text,
                            resume
                              ? {
                                  sessionId: resume.id,
                                  cwd: resume.cwd,
                                  title: resume.title,
                                  updatedAt: resume.updatedAt,
                                }
                              : undefined,
                          );
                          setResume(null);
                        }
                      : undefined
                  }
                  files={filesFor(space)}
                  multiRepo={(space?.repos.length ?? 0) > 1}
                  composerAbove={
                    resume ? (
                      <ResumeChip session={resume} onClear={() => setResume(null)} />
                    ) : undefined
                  }
                  below={
                    space && !resume ? (
                      <PickUp sessions={sessions} space={space} onPick={setResume} />
                    ) : undefined
                  }
                />
              )}
            </div>
          </div>
          {!thread && !setupOpen && space && <ShortcutHints />}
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
      <ConfirmDialog
        copy={confirm?.copy ?? null}
        onConfirm={() => confirm?.run()}
        onClose={() => setConfirm(null)}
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
