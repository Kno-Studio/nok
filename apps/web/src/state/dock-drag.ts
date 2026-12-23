import { type PointerEvent as ReactPointerEvent, type RefObject, useEffect } from "react";
import type { Arrangement, Box } from "@/lib/arrange";
import { type DockItem, type DockTarget, dock, dropTarget } from "@/lib/dock";
import { type Layout, paneById, THREAD } from "@/lib/layout";
import { createStore, useStore } from "@/lib/store";
import { paneName, TOOL_INFO } from "@/lib/tools";
import { getLayout, moveItem } from "./layout";
import { nothingOpen } from "./workbench";

/** Somewhere panes can be dragged: the window itself, or the map of it in Settings. */
type Board = (layout: Layout) => Arrangement;

export interface DockDrag {
  item: DockItem;
  /** The pointer, in the page. */
  x: number;
  y: number;
  /** Where it would land, in the page. */
  drop: { box: Box; label: string } | null;
  /** The panes wouldn't fit side by side with it here. */
  crowded: boolean;
}

const boards = new WeakMap<Element, Board>();
const drag = createStore<{ now: DockDrag | null }>({ now: null });
/** How far a press moves before it's a drag. */
const THRESHOLD = 6;

export const useDockDrag = () => useStore(drag, (s) => s.now);

/** Lets panes be dragged within an element that shows them as `board` arranges them. */
export function useDockBoard(ref: RefObject<HTMLElement | null>, board: Board) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    boards.set(el, board);
    return () => void boards.delete(el);
  }, [ref, board]);
}

export function itemName(item: DockItem, layout = getLayout()): string {
  if ("tool" in item) return TOOL_INFO[item.tool].label;
  const pane = paneById(layout, item.pane);
  return pane ? paneName(pane) : "Chat";
}

const SIDE_LABELS = { left: "Left", right: "Right", top: "Top", bottom: "Bottom" };

function dropLabel(layout: Layout, target: DockTarget): string {
  if ("edge" in target) return `${SIDE_LABELS[target.edge]} edge`;
  const pane = paneById(layout, target.pane);
  const name = pane ? paneName(pane) : "Chat";
  switch (target.side) {
    case "center":
      return target.pane === THREAD ? "Middle" : `With ${name}`;
    case "left":
      return `Left of ${name}`;
    case "right":
      return `Right of ${name}`;
    case "top":
      return `Above ${name}`;
    case "bottom":
      return `Below ${name}`;
  }
}

/** Follows a press on a tab, a pane's handle or a tile, and docks it where it's let go. */
export function pressToDock(e: ReactPointerEvent<HTMLElement>, item: DockItem) {
  const el = e.currentTarget.closest("[data-dock-board]");
  const board = el && boards.get(el);
  if (e.button !== 0 || !board) return;
  const from = { x: e.clientX, y: e.clientY };
  let target: DockTarget | null = null;

  const aim = (x: number, y: number) => {
    const layout = getLayout();
    const now = board(layout);
    const rect = el.getBoundingClientRect();
    const scale = rect.width / now.width;
    target = dropTarget(layout, item, now, (x - rect.left) / scale, (y - rect.top) / scale);
    const next = target && dock(layout, item, target, now);
    const after = next && board(next.layout);
    const crowded = after?.compact === true && !now.compact;
    if (!target || !next || !after || crowded) {
      target = null;
      drag.set({ now: { item, x, y, drop: null, crowded } });
      return;
    }
    const box = after.panes[next.pane]?.box;
    drag.set({
      now: {
        item,
        x,
        y,
        crowded,
        drop: box
          ? {
              box: {
                x: rect.left + box.x * scale,
                y: rect.top + box.y * scale,
                width: box.width * scale,
                height: box.height * scale,
              },
              label: dropLabel(layout, target),
            }
          : null,
      },
    });
  };

  const onMove = ({ clientX, clientY, buttons }: PointerEvent) => {
    // The release can be missed, e.g. over the desktop app's own browser view.
    if ((buttons & 1) === 0) {
      stop();
      return;
    }
    const near = Math.hypot(clientX - from.x, clientY - from.y) < THRESHOLD;
    if (!near || drag.get().now) aim(clientX, clientY);
  };
  const stop = () => {
    drag.set({ now: null });
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", stop);
    window.removeEventListener("blur", stop);
    window.removeEventListener("keydown", onKey, true);
  };
  const onUp = () => {
    if (drag.get().now) {
      // The press ends in a click, which isn't meant for what's under it.
      const swallow = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true));
      if (target) moveItem(item, target, board(getLayout()), nothingOpen);
    }
    stop();
  };
  const onKey = (key: KeyboardEvent) => {
    if (key.key !== "Escape" || !drag.get().now) return;
    key.preventDefault();
    key.stopPropagation();
    stop();
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", stop);
  window.addEventListener("blur", stop);
  window.addEventListener("keydown", onKey, true);
}
