import { desktopBridge } from "@nok/client-runtime";
import { closeNext } from "@/lib/close-next";
import { anyDialogOpen } from "@/lib/dialogs";
import { paneById, paneOf, toolPanes } from "@/lib/layout";
import { activeIn } from "@/lib/workbench-tabs";
import { getExpanded, getLayout, showPane } from "./layout";
import { getSession } from "./session";
import { showNewThread, ui } from "./ui";
import { closeWorkbenchTab, currentTabs } from "./workbench";

const section = (pane: string) =>
  document.querySelector<HTMLElement>(`[data-work-pane="${CSS.escape(pane)}"]`);

function focusedPane(): string | undefined {
  // A page in the Browser tab has its own focus, which this document can't see.
  if (!document.hasFocus()) return paneOf(getLayout(), "browser")?.id;
  return document.activeElement?.closest<HTMLElement>("[data-work-pane]")?.dataset.workPane;
}

/** ⌘W. Returns false where there's nothing left that Nok can close. */
export function closeOne(): boolean {
  const set = currentTabs();
  const layout = getLayout();
  const tabIn = (id: string) => activeIn(set, paneById(layout, id)?.tools ?? []);
  const focused = focusedPane();
  const welcome = ui.get().view === "welcome";
  const next = closeNext({
    dialog: anyDialogOpen(),
    panes: welcome ? [] : toolPanes(layout).filter((pane) => pane.open),
    expanded: getExpanded(),
    focused: focused ? { id: focused, tab: tabIn(focused) !== undefined } : null,
    latest: activeIn(
      set,
      toolPanes(layout).flatMap((pane) => pane.tools),
    )?.kind,
    thread: !welcome && getSession().getState().activeThreadId !== null,
  });
  switch (next.kind) {
    case "dialog":
      // Each dialog already knows how to close on Esc.
      (document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
      return true;
    case "tab": {
      const tab = tabIn(next.pane);
      if (tab) closeWorkbenchTab(tab);
      if (activeIn(currentTabs(), paneById(layout, next.pane)?.tools ?? [])) {
        // Stay in the pane, so that the next press closes its next tab.
        section(next.pane)?.focus();
      } else showPane(next.pane, false);
      return true;
    }
    case "pane":
      showPane(next.pane, false);
      return true;
    case "thread":
      getSession().openThread(null);
      showNewThread();
      return true;
    case "window":
      if (!desktopBridge()) return false;
      window.close();
      return true;
  }
}
