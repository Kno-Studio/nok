import { Toaster } from "@nok/ui/components/sonner";
import { CommandPalette } from "@/components/palette/CommandPalette";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { WelcomeScreen } from "@/components/welcome/WelcomeScreen";
import { Workbench } from "@/components/workbench/Workbench";
import { useAttention } from "@/hooks/useAttention";
import { useFreshAgents } from "@/hooks/useFreshAgents";
import { useRevealChanges } from "@/hooks/useRevealChanges";
import { useSyncedTabs } from "@/hooks/useSyncedTabs";
import { useSystemNotifications } from "@/hooks/useSystemNotifications";
import { useTheme } from "@/hooks/useTheme";
import { useThreadToasts } from "@/hooks/useThreadToasts";
import { anyDialogOpen } from "@/lib/dialogs";
import { digitIndex } from "@/shortcuts/registry";
import { useShortcuts } from "@/shortcuts/useShortcuts";
import { useBrowserFeed } from "@/state/browser";
import { closeOne } from "@/state/close";
import { stopDictation, toggleDictation } from "@/state/dictation";
import { toggleSidebar } from "@/state/layout";
import { openFolder } from "@/state/projects";
import { usePullFeed } from "@/state/pulls";
import { getSession, useNok } from "@/state/session";
import { useTerminalFeed } from "@/state/terminals";
import { openSettings, showNewThread, showThread, ui, useUi } from "@/state/ui";
import { findFile, toggleTerminal, toggleWorkbench } from "@/state/workbench";
import { Dialogs } from "./Dialogs";
import { MainPane } from "./MainPane";
import { PaneFrame } from "./PaneFrame";
import { ShortcutSheet } from "./ShortcutSheet";

export function Shell() {
  const session = getSession();
  const theme = useUi((s) => s.theme);
  const view = useUi((s) => s.view);
  const thread = useNok((s) => (s.activeThreadId ? s.threads.byId[s.activeThreadId] : undefined));
  const waiting = useNok(
    (s) => s.threads.order.filter((id) => s.threads.byId[id]?.status === "waiting").length,
  );
  useTheme();
  useAttention(waiting);
  useFreshAgents();
  useThreadToasts();
  useSystemNotifications();
  useRevealChanges(thread);
  useSyncedTabs(thread);
  useTerminalFeed();
  useBrowserFeed();
  usePullFeed();

  const running = thread?.status === "running" || thread?.status === "waiting";
  useShortcuts({
    palette: () => ui.set({ paletteOpen: !ui.get().paletteOpen, settingsOpen: false }),
    settings: () => (ui.get().settingsOpen ? ui.set({ settingsOpen: false }) : openSettings()),
    shortcuts: () => ui.set({ shortcutsOpen: !ui.get().shortcutsOpen, settingsOpen: false }),
    "new-thread": () => {
      session.openThread(null);
      showNewThread();
    },
    "open-folder": () => void openFolder(),
    sidebar: toggleSidebar,
    workbench: toggleWorkbench,
    terminal: () => void toggleTerminal(),
    "find-file": findFile,
    // Holding the keys down would close everything.
    close: (e) => e?.repeat || closeOne(),
    "switch-profile": (e) => {
      const profile = e ? session.getState().profiles?.[digitIndex(e)] : undefined;
      if (!profile) return false;
      session.selectProfile(profile.id);
      showThread();
    },
    dictate: () => !anyDialogOpen() && toggleDictation(),
    stop: () => {
      if (stopDictation()) return;
      if (!running || anyDialogOpen()) return false;
      session.interrupt();
    },
  });

  return (
    <>
      {view === "welcome" ? (
        // The welcome stands alone: no panes until there's something to put in them.
        <main className="flex h-full flex-col bg-canvas">
          <div className="app-drag h-header shrink-0" />
          <div className="min-h-0 flex-1">
            <WelcomeScreen />
          </div>
        </main>
      ) : (
        <PaneFrame
          sidebar={<Sidebar />}
          main={<MainPane />}
          tools={(pane) => <Workbench pane={pane} thread={thread} />}
        />
      )}
      <CommandPalette />
      <ShortcutSheet />
      <Dialogs />
      <Toaster theme={theme} />
    </>
  );
}
