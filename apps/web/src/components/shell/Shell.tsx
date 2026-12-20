import { changeCount } from "@nok/client-runtime";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@nok/ui/components/resizable";
import { Toaster } from "@nok/ui/components/sonner";
import { useEffect, useRef } from "react";
import { useDefaultLayout } from "react-resizable-panels";
import { CommandPalette } from "@/components/palette/CommandPalette";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { Workbench } from "@/components/workbench/Workbench";
import { useAttention } from "@/hooks/useAttention";
import { useSystemNotifications } from "@/hooks/useSystemNotifications";
import { useTheme } from "@/hooks/useTheme";
import { useThreadToasts } from "@/hooks/useThreadToasts";
import { digitIndex } from "@/shortcuts/registry";
import { useShortcuts } from "@/shortcuts/useShortcuts";
import { getSession, useNok } from "@/state/session";
import { findFile, openSettings, showWorkbench, ui, useUi } from "@/state/ui";
import { Dialogs } from "./Dialogs";
import { MainPane } from "./MainPane";
import { ShortcutSheet } from "./ShortcutSheet";

const SIDEBAR = { defaultSize: 256, minSize: 208, maxSize: 360 };
const WORKBENCH = { defaultSize: 480, minSize: 360, maxSize: 720 };
const MAIN_MIN = 480;

const anyDialogOpen = () => document.querySelector("[role=dialog], [role=alertdialog]") !== null;

export function Shell() {
  const session = getSession();
  const sidebarOpen = useUi((s) => s.sidebarOpen);
  const workbenchOpen = useUi((s) => s.workbenchOpen);
  const theme = useUi((s) => s.theme);
  const thread = useNok((s) => (s.activeThreadId ? s.threads.byId[s.activeThreadId] : undefined));
  const waiting = useNok(
    (s) => s.threads.order.filter((id) => s.threads.byId[id]?.status === "waiting").length,
  );
  useTheme();
  useAttention(waiting);
  useThreadToasts();
  useSystemNotifications();

  const running = thread?.status === "running" || thread?.status === "waiting";
  useShortcuts({
    palette: () => ui.set({ paletteOpen: !ui.get().paletteOpen }),
    settings: () => openSettings(),
    shortcuts: () => ui.set({ shortcutsOpen: !ui.get().shortcutsOpen }),
    "new-thread": () => {
      session.openThread(null);
      ui.set({ view: "thread", resume: null });
    },
    sidebar: () => ui.set({ sidebarOpen: !ui.get().sidebarOpen }),
    workbench: () => ui.set({ workbenchOpen: !ui.get().workbenchOpen }),
    terminal: () => showWorkbench("terminal"),
    "find-file": () => findFile(),
    "switch-profile": (e) => {
      const profile = e ? session.getState().profiles?.[digitIndex(e)] : undefined;
      if (!profile) return false;
      session.selectProfile(profile.id);
      ui.set({ view: "thread" });
    },
    stop: () => {
      if (!running || anyDialogOpen()) return false;
      session.interrupt();
    },
  });

  // The workbench opens by itself when the open thread first has changes.
  const changes = thread ? changeCount(thread) : 0;
  const seenChanges = useRef<string | null>(null);
  useEffect(() => {
    if (!thread || changes === 0 || seenChanges.current === thread.id) return;
    seenChanges.current = thread.id;
    ui.set({ workbenchOpen: true });
  }, [thread, changes]);

  const panes = [sidebarOpen && "sidebar", "main", workbenchOpen && "workbench"].filter(
    (id): id is string => typeof id === "string",
  );
  const layout = useDefaultLayout({ id: "nok.shell", panelIds: panes, storage: localStorage });

  return (
    <>
      <ResizablePanelGroup
        orientation="horizontal"
        className="bg-canvas text-fg"
        defaultLayout={layout.defaultLayout}
        onLayoutChanged={layout.onLayoutChanged}
      >
        {sidebarOpen && (
          <>
            <ResizablePanel id="sidebar" groupResizeBehavior="preserve-pixel-size" {...SIDEBAR}>
              <Sidebar />
            </ResizablePanel>
            <ResizableHandle />
          </>
        )}
        <ResizablePanel id="main" minSize={MAIN_MIN}>
          <MainPane />
        </ResizablePanel>
        {workbenchOpen && (
          <>
            <ResizableHandle />
            <ResizablePanel id="workbench" groupResizeBehavior="preserve-pixel-size" {...WORKBENCH}>
              <Workbench thread={thread} />
            </ResizablePanel>
          </>
        )}
      </ResizablePanelGroup>
      <CommandPalette />
      <ShortcutSheet />
      <Dialogs />
      <Toaster theme={theme} />
    </>
  );
}
