import { IconAction } from "@nok/ui/components/icon-action";
import { LayoutMap, type MapPane, MapTile } from "@nok/ui/components/layout-picker";
import { Eye, EyeOff, MessageSquare, PanelLeft } from "lucide-react";
import { useCallback, useMemo, useRef } from "react";
import { useWindowSize } from "@/hooks/useWindowSize";
import { arrange } from "@/lib/arrange";
import { type Layout, paneById, setOpen, THREAD } from "@/lib/layout";
import { inOrder, paneName, TOOL_INFO } from "@/lib/tools";
import { pressToDock, useDockBoard } from "@/state/dock-drag";
import { showPane, toggleSidebar, useLayout } from "@/state/layout";
import { mapPanes } from "./layout-map";

/** The window as it is now, to drag panes and single tools around in. Hidden panes show dimmed. */
export function LayoutBoard() {
  const layout = useLayout((s) => s.current);
  const { width, height } = useWindowSize();
  const host = useRef<HTMLDivElement>(null);
  const board = useCallback(
    (next: Layout) => {
      const all = setOpen(next, () => true);
      const shown = { ...all, sidebar: { ...all.sidebar, open: true } };
      // Always wide enough for the panes to sit side by side.
      const wide = Math.max(width, 1440);
      return arrange(shown, wide, Math.round((wide * height) / width));
    },
    [width, height],
  );
  useDockBoard(host, board);
  const now = useMemo(() => board(layout), [board, layout]);

  const panes = mapPanes(now).map((pane): MapPane => {
    if (pane.kind === "sidebar") {
      const { open } = layout.sidebar;
      return {
        ...pane,
        content: (
          <MapTile
            icon={<PanelLeft />}
            label="Sidebar"
            dimmed={!open}
            action={
              <IconAction
                icon={open ? Eye : EyeOff}
                label={open ? "Hide sidebar" : "Show sidebar"}
                onClick={toggleSidebar}
              />
            }
          />
        ),
      };
    }
    if (pane.kind === "thread") {
      return {
        ...pane,
        content: (
          <MapTile
            icon={<MessageSquare />}
            label="Chat"
            onPointerDown={(e) => pressToDock(e, { pane: THREAD })}
          />
        ),
      };
    }
    const tools = paneById(layout, pane.id);
    if (!tools) return pane;
    const name = paneName(tools);
    return {
      ...pane,
      content: (
        <MapTile
          label={name}
          dimmed={!tools.open}
          onPointerDown={(e) => pressToDock(e, { pane: pane.id })}
          items={inOrder(tools.tools).map((tool) => {
            const { icon: Icon, label } = TOOL_INFO[tool];
            return {
              id: tool,
              label,
              icon: <Icon />,
              onPointerDown: (e) => pressToDock(e, { tool }),
            };
          })}
          action={
            <IconAction
              icon={tools.open ? Eye : EyeOff}
              label={`${tools.open ? "Hide" : "Show"} ${name.toLowerCase()}`}
              onClick={() => showPane(pane.id, !tools.open)}
            />
          }
        />
      ),
    };
  });

  return (
    <div ref={host} data-dock-board="" style={{ aspectRatio: now.width / now.height }}>
      <LayoutMap panes={panes} className="size-full" />
    </div>
  );
}
