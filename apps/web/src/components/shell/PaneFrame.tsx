import { SidePane } from "@nok/ui/components/side-pane";
import { PanelLeft, PanelRight } from "lucide-react";
import type { ReactNode } from "react";
import { useWindowWidth } from "@/hooks/useWindowWidth";
import { paneLayout, SIDEBAR, WORKBENCH } from "@/lib/pane-layout";
import { setPaneWidth, toggleSidebar, toggleWorkbench, useUi } from "@/state/ui";
import { PaneToggle } from "./PaneToggle";

interface PaneFrameProps {
  sidebar: ReactNode;
  main: ReactNode;
  workbench: ReactNode;
}

export function PaneFrame({ sidebar, main, workbench }: PaneFrameProps) {
  const sidebarOpen = useUi((s) => s.sidebarOpen);
  const workbenchOpen = useUi((s) => s.workbenchOpen);
  const saved = useUi((s) => s.paneWidths);
  const layout = paneLayout(useWindowWidth(), saved);

  return (
    <div className="relative flex h-full overflow-hidden bg-canvas text-fg">
      <SidePane
        side="left"
        label="sidebar"
        open={sidebarOpen}
        width={layout.sidebar}
        min={SIDEBAR.min}
        max={SIDEBAR.max}
        onResize={(width) => setPaneWidth("sidebar", width)}
        onReset={() => setPaneWidth("sidebar")}
      >
        {sidebar}
      </SidePane>
      <div className="h-full min-w-0 flex-1">{main}</div>
      <SidePane
        side="right"
        label="workbench"
        open={workbenchOpen}
        width={layout.workbench}
        min={WORKBENCH.min}
        max={layout.workbenchMax}
        overlay={layout.overlay}
        onResize={(width) => setPaneWidth("workbench", width)}
        onReset={() => setPaneWidth("workbench")}
      >
        {workbench}
      </SidePane>
      <PaneToggle
        id="sidebar"
        name="sidebar"
        open={sidebarOpen}
        onToggle={toggleSidebar}
        className="left-window-inset pl-2"
      >
        <PanelLeft className="size-4" strokeWidth={1.75} />
      </PaneToggle>
      <PaneToggle
        id="workbench"
        name="workbench"
        open={workbenchOpen}
        onToggle={toggleWorkbench}
        className="right-0 pr-2"
      >
        <PanelRight className="size-4" strokeWidth={1.75} />
      </PaneToggle>
    </div>
  );
}
