import { type Arrangement, type Box, DOCK_SIZE } from "./arrange";
import {
  type Axis,
  isSplit,
  isToolPane,
  type Layout,
  type Leaf,
  leaves,
  type PaneNode,
  paneById,
  paneOf,
  type Side,
  THREAD,
  type Tool,
  type ToolPane,
  tidy,
  without,
} from "./layout";

/** What is being moved: one tool, or a pane with everything in it. */
export type DockItem = { tool: Tool } | { pane: string };

/** An outer edge, a side of a pane, or a pane's centre. */
export type DockTarget = { edge: Side } | { pane: string; side: Side | "center" };

/** The thread's width once another pane takes the middle. */
const THREAD_ASIDE = 440;
/** How close to the outer edge docks across everything. Less at the top, where the tabs are. */
const EDGE = { top: 8, other: 24 };
/** The part of a pane, from each side, that docks to that side. */
const SIDE_SHARE = 0.28;
/** Over another pane's tabs, a drop joins them. */
const HEADER = 44;

const axisOf = (side: Side): Axis => (side === "left" || side === "right" ? "row" : "column");
const isFirst = (side: Side) => side === "left" || side === "top";
const lengthOf = (box: Box, axis: Axis) => (axis === "row" ? box.width : box.height);
const inside = (b: Box, x: number, y: number) =>
  x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height;

/** The pane an item is, or would leave empty by moving. Null for one tool of several. */
export function wholePane(layout: Layout, item: DockItem): string | null {
  if ("pane" in item) return item.pane;
  const from = paneOf(layout, item.tool);
  return from?.tools.length === 1 ? from.id : null;
}

/** Writes down the sizes on screen, so that regrouping the tree doesn't change them. */
function settle(node: PaneNode, sizes: Record<string, number>, path: number[] = []): PaneNode {
  const size = sizes[path.join(".")] ?? node.size;
  if (!isSplit(node)) return { ...node, size };
  return {
    ...node,
    size,
    children: node.children.map((child, i) => settle(child, sizes, [...path, i])),
  };
}

function replace(node: PaneNode, id: string, make: (leaf: Leaf) => PaneNode): PaneNode {
  if (!isSplit(node)) return node.id === id ? make(node) : node;
  return { ...node, children: node.children.map((child) => replace(child, id, make)) };
}

const pair = (side: Side, added: PaneNode, other: PaneNode, size: number): PaneNode => ({
  axis: axisOf(side),
  size,
  children: isFirst(side) ? [added, other] : [other, added],
});

function beside(
  root: PaneNode,
  id: string,
  side: Side,
  leaf: Leaf,
  room: number,
  size: number,
): PaneNode {
  const other = Math.max(0, room - size);
  return tidy(
    replace(root, id, (target) =>
      pair(side, { ...leaf, size }, { ...target, size: other }, target.size),
    ),
  );
}

function freshId(layout: Layout, tool: Tool): string {
  const taken = new Set(leaves(layout.root).map((leaf) => leaf.id));
  if (!taken.has(tool)) return tool;
  let n = 2;
  while (taken.has(`${tool}-${n}`)) n++;
  return `${tool}-${n}`;
}

/** Lifts the item out of the tree. */
function lift(layout: Layout, item: DockItem): { root: PaneNode | null; leaf: Leaf } | null {
  const id = wholePane(layout, item);
  if (id !== null) {
    const leaf = leaves(layout.root).find((l) => l.id === id);
    if (!leaf) return null;
    const lifted = isToolPane(leaf) ? { ...leaf, open: true } : leaf;
    return { root: without(layout.root, (l) => l.id === id), leaf: lifted };
  }
  if (!("tool" in item)) return null;
  const from = paneOf(layout, item.tool);
  if (!from) return null;
  const tools = from.tools.filter((tool) => tool !== item.tool);
  return {
    root: replace(layout.root, from.id, (leaf) => ({ ...leaf, tools }) as ToolPane),
    leaf: { id: freshId(layout, item.tool), tools: [item.tool], open: true, size: 0 },
  };
}

/** Moves an item, and says which pane it ended up in. Null when that changes nothing. */
export function dock(
  before: Layout,
  item: DockItem,
  target: DockTarget,
  now: Arrangement,
): { layout: Layout; pane: string } | null {
  const layout: Layout = now.compact ? before : { ...before, root: settle(before.root, now.sizes) };
  const whole = wholePane(layout, item);
  if ("pane" in target && target.pane === whole) return null;
  const lifted = lift(layout, item);
  if (!lifted?.root) return null;
  const { root, leaf } = lifted;
  const fill = layout.fill === whole && whole !== THREAD ? THREAD : layout.fill;

  if ("edge" in target) {
    const axis = axisOf(target.edge);
    const size = Math.min(DOCK_SIZE[axis], Math.round(lengthOf(now.area, axis) / 2));
    const next = tidy(
      pair(target.edge, { ...leaf, size }, { ...root, size: lengthOf(now.area, axis) - size }, 0),
    );
    return { layout: { ...layout, fill, root: next }, pane: leaf.id };
  }

  const box = now.panes[target.pane]?.box;
  if (!box) return null;
  if (target.side !== "center") {
    const axis = axisOf(target.side);
    const half = Math.round(lengthOf(box, axis) / 2);
    const size = target.pane === THREAD ? Math.min(DOCK_SIZE[axis], half) : half;
    return {
      layout: {
        ...layout,
        fill,
        root: beside(root, target.pane, target.side, leaf, lengthOf(box, axis), size),
      },
      pane: leaf.id,
    };
  }

  if (target.pane === THREAD) return takeMiddle(layout, root, leaf, box, now);
  if (leaf.id === THREAD) return swapWithThread(layout, target.pane);
  if (!isToolPane(leaf)) return null;
  const joined = replace(root, target.pane, (into) =>
    isToolPane(into) ? { ...into, open: true, tools: [...into.tools, ...leaf.tools] } : into,
  );
  return { layout: { ...layout, fill, root: joined }, pane: target.pane };
}

/** The pane fills the middle and the thread moves aside, to the side the pane came from. */
function takeMiddle(layout: Layout, root: PaneNode, leaf: Leaf, thread: Box, now: Arrangement) {
  const from = now.panes[leaf.id]?.box;
  const side = from && from.x + from.width <= thread.x ? "right" : "left";
  const size = DOCK_SIZE.row;
  const next = beside(root, THREAD, side, leaf, size + THREAD_ASIDE, size);
  return { layout: { ...layout, fill: leaf.id, root: next }, pane: leaf.id };
}

function swapWithThread(layout: Layout, id: string) {
  const pane = paneById(layout, id);
  const thread = leaves(layout.root).find((leaf) => leaf.id === THREAD);
  if (!pane || !thread) return null;
  const swap = (node: PaneNode): PaneNode => {
    if (isSplit(node)) return { ...node, children: node.children.map(swap) };
    if (node.id === THREAD) return { ...pane, size: node.size };
    return node.id === id ? { ...thread, size: node.size } : node;
  };
  const fill = layout.fill === THREAD ? id : layout.fill === id ? THREAD : layout.fill;
  return { layout: { ...layout, fill, root: swap(layout.root) }, pane: THREAD };
}

/** Where a drop at a point would dock, or null where it would do nothing. */
export function dropTarget(
  layout: Layout,
  item: DockItem,
  now: Arrangement,
  x: number,
  y: number,
): DockTarget | null {
  const { area } = now;
  if (!inside(area, x, y)) return null;
  const whole = wholePane(layout, item);
  if (y - area.y < EDGE.top) return { edge: "top" };
  if (x - area.x < EDGE.other) return { edge: "left" };
  if (area.x + area.width - x < EDGE.other) return { edge: "right" };
  if (area.y + area.height - y < EDGE.other) return { edge: "bottom" };

  const under = Object.entries(now.panes)
    .filter(([, pane]) => pane.open && inside(pane.box, x, y))
    .sort(([, a], [, b]) => Number(b.floating) - Number(a.floating))[0];
  if (!under) return null;
  const [id, { box }] = under;
  if (id === whole) return null;
  const from = "tool" in item ? paneOf(layout, item.tool)?.id : item.pane;
  const center: DockTarget | null = id === from ? null : { pane: id, side: "center" };
  if (id !== THREAD && y - box.y < HEADER) return center;

  const gaps: [Side, number][] = [
    ["left", (x - box.x) / box.width],
    ["right", (box.x + box.width - x) / box.width],
    ["top", (y - box.y) / box.height],
    ["bottom", (box.y + box.height - y) / box.height],
  ];
  const [side, gap] = gaps.reduce((a, b) => (b[1] < a[1] ? b : a));
  return gap < SIDE_SHARE ? { pane: id, side } : center;
}
