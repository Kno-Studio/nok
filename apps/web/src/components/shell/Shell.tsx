import { Toaster } from "@nok/ui/components/sonner";
import { CommandPalette } from "@/components/palette/CommandPalette";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { Workbench } from "@/components/workbench/Workbench";
import { useAttention } from "@/hooks/useAttention";
import { useRevealChanges } from "@/hooks/useRevealChanges";
import { useSystemNotifications } from "@/hooks/useSystemNotifications";
import { useTheme } from "@/hooks/useTheme";
import { useThreadToasts } from "@/hooks/useThreadToasts";
import { digitIndex } from "@/shortcuts/registry";
import { useShortcuts } from "@/shortcuts/useShortcuts";
import { getSession, useNok } from "@/state/session";
import {
  findFile,
  openSettings,
  showNewThread,
  showThread,
  showWorkbench,
  toggleSidebar,
  toggleWorkbench,
  ui,
  useUi,
} from "@/state/ui";
import { Dialogs } from "./Dialogs";
import { MainPane } from "./MainPane";
import { PaneFrame } from "./PaneFrame";
import { ShortcutSheet } from "./ShortcutSheet";

const anyDialogOpen = () => document.querySelector("[role=dialog], [role=alertdialog]") !== null;

export function Shell() {
  const session = getSession();
  const theme = useUi((s) => s.theme);
  const thread = useNok((s) => (s.activeThreadId ? s.threads.byId[s.activeThreadId] : undefined));
  const waiting = useNok(
    (s) => s.threads.order.filter((id) => s.threads.byId[id]?.status === "waiting").length,
  );
  useTheme();
  useAttention(waiting);
  useThreadToasts();
  useSystemNotifications();
  useRevealChanges(thread);

  const running = thread?.status === "running" || thread?.status === "waiting";
  useShortcuts({
    palette: () => ui.set({ paletteOpen: !ui.get().paletteOpen, settingsOpen: false }),
    settings: () => (ui.get().settingsOpen ? ui.set({ settingsOpen: false }) : openSettings()),
    shortcuts: () => ui.set({ shortcutsOpen: !ui.get().shortcutsOpen, settingsOpen: false }),
    "new-thread": () => {
      session.openThread(null);
      showNewThread();
    },
    sidebar: toggleSidebar,
    workbench: toggleWorkbench,
    terminal: () => showWorkbench("terminal"),
    "find-file": () => findFile(),
    "switch-profile": (e) => {
      const profile = e ? session.getState().profiles?.[digitIndex(e)] : undefined;
      if (!profile) return false;
      session.selectProfile(profile.id);
      showThread();
    },
    stop: () => {
      if (!running || anyDialogOpen()) return false;
      session.interrupt();
    },
  });

  return (
    <>
      <PaneFrame
        sidebar={<Sidebar />}
        main={<MainPane />}
        workbench={<Workbench thread={thread} />}
      />
      <CommandPalette />
      <ShortcutSheet />
      <Dialogs />
      <Toaster theme={theme} />
    </>
  );
}
