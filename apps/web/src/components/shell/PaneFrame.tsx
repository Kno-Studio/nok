import { SidePane } from "@nok/ui/components/side-pane";
import { cn } from "cn";
import { PanelLeft, PanelRight } from "lucide-react";
import type { ReactNode } from "react";
import { useWindowWidth } from "@/hooks/useWindowWidth";
import { paneLayout, SIDEBAR, WORKBENCH } from "@/lib/pane-layout";
import { useAppearance } from "@/state/appearance";
import { setPanes, setPaneWidth, toggleSidebar, useUi } from "@/state/ui";
import { toggleWorkbench } from "@/state/workbench";
import { PaneToggle } from "./PaneToggle";

interface PaneFrameProps {
  sidebar: ReactNode;
  main: ReactNode;
  workbench: ReactNode;
}

const AT_START = "left-window-inset pl-2";
const AT_END = "right-0 pr-2";

export function PaneFrame({ sidebar, main, workbench }: PaneFrameProps) {
  const sidebarOpen = useUi((s) => s.sidebarOpen);
  const workbenchOpen = useUi((s) => s.workbenchOpen);
  const saved = useUi((s) => s.paneWidths);
  const expanded = useUi((s) => s.workbenchOpen && s.workbenchExpanded);
  const flipped = useAppearance((a) => a.sidebarSide === "right");
  const windowWidth = useWindowWidth();
  const layout = paneLayout(windowWidth, saved);
  const [SidebarIcon, WorkbenchIcon] = flipped ? [PanelRight, PanelLeft] : [PanelLeft, PanelRight];

  return (
    // Reversed rather than reordered, so changing sides keeps what the panes hold.
    <div
      className={cn(
        "relative flex h-full overflow-hidden bg-canvas text-fg",
        flipped && "flex-row-reverse",
      )}
    >
      <SidePane
        side={flipped ? "right" : "left"}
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
      <div inert={expanded} className={cn("h-full min-w-0 flex-1", expanded && "invisible")}>
        {main}
      </div>
      <SidePane
        side={flipped ? "left" : "right"}
        label="workbench"
        open={workbenchOpen}
        width={expanded ? windowWidth - (sidebarOpen ? layout.sidebar : 0) : layout.workbench}
        min={WORKBENCH.min}
        max={layout.workbenchMax}
        overlay={layout.overlay}
        onResize={(width) => {
          if (expanded) setPanes({ workbenchExpanded: false });
          setPaneWidth("workbench", width);
        }}
        onReset={() => setPaneWidth("workbench")}
      >
        {workbench}
      </SidePane>
      <PaneToggle
        id="sidebar"
        name="sidebar"
        open={sidebarOpen}
        onToggle={toggleSidebar}
        className={flipped ? AT_END : AT_START}
      >
        <SidebarIcon className="size-4" strokeWidth={1.75} />
      </PaneToggle>
      <PaneToggle
        id="workbench"
        name="workbench"
        open={workbenchOpen}
        onToggle={toggleWorkbench}
        className={flipped ? AT_START : AT_END}
      >
        <WorkbenchIcon className="size-4" strokeWidth={1.75} />
      </PaneToggle>
    </div>
  );
}
