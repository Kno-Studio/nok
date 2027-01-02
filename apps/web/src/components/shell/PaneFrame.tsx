import { Pane, PaneEdge } from "@nok/ui/components/pane";
import { PanelLeft, PanelRight } from "lucide-react";
import { type ReactNode, useCallback, useMemo, useRef } from "react";
import { usePanesSliding } from "@/hooks/usePanesSliding";
import { useWindowSize } from "@/hooks/useWindowSize";
import { arrange, type Box, type Placed, type Splitter } from "@/lib/arrange";
import {
  type Axis,
  type Layout,
  paneById,
  SIDEBAR,
  THREAD,
  type ToolPane,
  toolPanes,
} from "@/lib/layout";
import { paneName } from "@/lib/tools";
import { workPanes } from "@/lib/work-panes";
import { useDockBoard } from "@/state/dock-drag";
import { setSize, toggleSidebar, useLayout } from "@/state/layout";
import { toggleWorkbench } from "@/state/workbench";
import { DockOverlay } from "./DockOverlay";
import { PaneToggle } from "./PaneToggle";
import { Corners } from "./pane-corners";

interface PaneFrameProps {
  sidebar: ReactNode;
  main: ReactNode;
  tools: (pane: ToolPane) => ReactNode;
}

const AT_START = "left-window-inset pl-2";
const AT_END = "right-0 pr-2";

const foldBox = (box: Box, { x, y, width, height }: Box, axis: Axis | null): Box =>
  axis === "row" ? { ...box, y, height } : { ...box, x, width };

/** A hidden pane folds from where it last was, even if its neighbours have moved since. */
function folded(placed: Placed, last: Placed | undefined): Placed {
  if (placed.open || !last) return placed;
  return {
    ...placed,
    anchor: last.anchor,
    content: last.content,
    box: foldBox(placed.box, last.box, placed.folded),
  };
}

function edgeLabel(layout: Layout, { target }: Splitter): string {
  if (target === SIDEBAR) return "Resize sidebar";
  let node = layout.root;
  for (const at of target) {
    const child = "children" in node ? node.children[at] : undefined;
    if (child) node = child;
  }
  if (!("id" in node)) return "Resize panes";
  const pane = paneById(layout, node.id);
  return `Resize ${pane ? paneName(pane).toLowerCase() : "chat"}`;
}

/**
 * The window's panes, each placed on its own where the layout says. They are never nested or
 * reordered, so a pane that moves keeps its terminal, its scroll and what was typed in it.
 */
export function PaneFrame({ sidebar, main, tools }: PaneFrameProps) {
  const layout = useLayout((s) => s.current);
  const wanted = useLayout((s) => s.expanded);
  const { width, height } = useWindowSize();
  const now = useMemo(
    () => arrange(layout, width, height, wanted),
    [layout, width, height, wanted],
  );
  const expanded = wanted && now.panes[wanted]?.open ? wanted : null;
  const sliding = usePanesSliding(layout, expanded);
  const last = useRef<Record<string, Placed>>({});
  const lastEdges = useRef<Record<string, Box>>({});
  // A pane that was expanded stays on top until it's back in its place.
  const lifted = useRef<string | null>(null);
  if (expanded) lifted.current = expanded;
  else if (!sliding) lifted.current = null;
  const host = useRef<HTMLDivElement>(null);
  useDockBoard(
    host,
    useCallback((next: Layout) => arrange(next, width, height), [width, height]),
  );

  const flipped = layout.sidebar.side === "right";
  const [SidebarIcon, WorkbenchIcon] = flipped ? [PanelRight, PanelLeft] : [PanelLeft, PanelRight];
  const panes = toolPanes(layout);
  const work = workPanes(layout);

  const frame = (id: string, children: ReactNode) => {
    const raw = now.panes[id];
    if (!raw) return null;
    const placed = folded(raw, last.current[id]);
    if (placed.open) last.current[id] = placed;
    const { x, y, width: wide } = placed.box;
    return (
      <Pane
        key={id}
        box={placed.box}
        content={id === THREAD ? undefined : placed.content}
        anchor={placed.anchor}
        open={placed.open}
        covered={expanded !== null && id !== expanded && id !== SIDEBAR}
        sliding={sliding}
        floating={placed.floating || (sliding && id === lifted.current)}
        className={id === THREAD ? "bg-canvas" : "bg-raised"}
      >
        <Corners top={y === 0} start={y === 0 && x === 0} end={y === 0 && x + wide === width}>
          {children}
        </Corners>
      </Pane>
    );
  };

  const edgeBox = ({ key, open, folded, box }: Splitter) => {
    if (open) lastEdges.current[key] = box;
    const before = lastEdges.current[key];
    return folded && before ? foldBox(box, before, folded) : box;
  };

  return (
    <div
      ref={host}
      data-dock-board=""
      className="relative h-full overflow-hidden bg-canvas text-fg"
    >
      {frame(SIDEBAR, sidebar)}
      {frame(THREAD, main)}
      {/* In a fixed order, as moving an element in the page would reset its scroll. */}
      {panes
        .toSorted((a, b) => a.id.localeCompare(b.id))
        .map((pane) => frame(pane.id, tools(pane)))}
      {now.splitters.map((splitter) => (
        <PaneEdge
          key={splitter.key}
          label={edgeLabel(layout, splitter)}
          axis={splitter.axis}
          box={edgeBox(splitter)}
          open={splitter.open}
          value={splitter.value}
          min={splitter.min}
          max={splitter.max}
          toward={splitter.toward}
          quiet={splitter.quiet}
          sliding={sliding}
          onResize={(size) => setSize(splitter, size)}
          onReset={() => setSize(splitter)}
        />
      ))}
      <PaneToggle
        id="sidebar"
        name="sidebar"
        open={layout.sidebar.open}
        onToggle={toggleSidebar}
        className={flipped ? AT_END : AT_START}
      >
        <SidebarIcon className="size-4" strokeWidth={1.75} />
      </PaneToggle>
      <PaneToggle
        id="workbench"
        name="work panes"
        open={work.some((id) => now.panes[id]?.open)}
        onToggle={toggleWorkbench}
        className={flipped ? AT_START : AT_END}
      >
        <WorkbenchIcon className="size-4" strokeWidth={1.75} />
      </PaneToggle>
      <DockOverlay />
    </div>
  );
}
