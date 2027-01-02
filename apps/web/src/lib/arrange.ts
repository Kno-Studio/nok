import {
  type Axis,
  isSplit,
  isToolPane,
  type Layout,
  type Leaf,
  leaves,
  type PaneNode,
  SIDEBAR,
  type Split,
  THREAD,
  without,
} from "./layout";

export const SIDEBAR_WIDTH = { initial: 256, min: 208, max: 360 };
/** The smallest a pane gets, by the axis it is measured along. */
export const THREAD_MIN = { row: 400, column: 240 };
export const TOOLS_MIN = { row: 240, column: 120 };
/** The size a pane docks at, and goes back to when its edge is double-clicked. */
export const DOCK_SIZE = { row: 480, column: 280 };
/** How much of the thread still shows beside floating panes. */
const PEEK = 48;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The corner a pane's content holds on to while the pane slides open or shut. */
export interface Anchor {
  x: "start" | "end";
  y: "start" | "end";
}

export interface Placed {
  box: Box;
  /** What the content is laid out at, so that nothing reflows in a pane sliding shut. */
  content: { width: number; height: number };
  anchor: Anchor;
  open: boolean;
  /** Which way a hidden pane folded. */
  folded: Axis | null;
  /** Over the thread instead of beside it. */
  floating: boolean;
}

export interface Splitter {
  key: string;
  /** A closed one waits where its pane folded, so that it slides along when the pane opens. */
  open: boolean;
  /** Which way it folded with its pane. */
  folded: Axis | null;
  /** The node that a drag sizes, or the sidebar. */
  target: number[] | typeof SIDEBAR;
  /** `row` when the panes sit side by side, so the line is upright. */
  axis: Axis;
  box: Box;
  value: number;
  min: number;
  max: number;
  /** Whether moving right or down makes it bigger. */
  toward: 1 | -1;
  /** Beside the thread the surfaces differ, which is edge enough. */
  quiet: boolean;
}

export interface Arrangement {
  width: number;
  height: number;
  /** Everything but the sidebar. */
  area: Box;
  panes: Record<string, Placed>;
  splitters: Splitter[];
  /** The size each showing node got along its parent's axis, by its path. */
  sizes: Record<string, number>;
  /** No room for the panes side by side, so they float over the thread. */
  compact: boolean;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const isOpen = (node: PaneNode): boolean =>
  leaves(node).some((leaf) => !isToolPane(leaf) || leaf.open);
const shows = (node: PaneNode, id: string) =>
  leaves(node).some((leaf) => leaf.id === id && isOpen(leaf));

function minOf(node: PaneNode, axis: Axis): number {
  if (!isOpen(node)) return 0;
  if (!isSplit(node)) return (isToolPane(node) ? TOOLS_MIN : THREAD_MIN)[axis];
  const mins = node.children.map((child) => minOf(child, axis));
  return node.axis === axis ? sum(mins) : Math.max(...mins);
}

/** The child that takes the room the others leave. */
function fillIndex(split: Split, fill: string): number {
  for (const id of [fill, THREAD]) {
    const at = split.children.findIndex((child) => shows(child, id));
    if (at >= 0) return at;
  }
  return split.children.findIndex(isOpen);
}

/**
 * Divides `length` among a split's children. `spare` is the closed sidebar's room: only the
 * filling pane gets it, so toggling the sidebar never resizes the others.
 */
function divide(split: Split, length: number, spare: number, fill: string): number[] {
  const at = fillIndex(split, fill);
  const mins = split.children.map((child) => minOf(child, split.axis));
  const sizes = split.children.map((child, i) =>
    i === at || !isOpen(child) ? 0 : Math.max(child.size, mins[i] ?? 0),
  );
  const fillMin = mins[at] ?? 0;
  const over = sum(sizes) + fillMin - (length - spare);
  const slack = sum(sizes.map((size, i) => (i === at ? 0 : size - (mins[i] ?? 0))));
  const give = slack > 0 ? clamp(over / slack, 0, 1) : 0;
  let shared = sizes.map((size, i) =>
    i === at ? 0 : Math.round(size - (size - (mins[i] ?? 0)) * give),
  );
  const needed = sum(shared) + fillMin;
  if (needed > length) shared = shared.map((size) => Math.floor((size * length) / needed));
  shared[at] = length - sum(shared);
  return shared;
}

/** The leaves along one edge of a node. */
function facing(node: PaneNode, axis: Axis, end: "start" | "end"): Leaf[] {
  if (!isSplit(node)) return [node];
  const open = node.children.filter(isOpen);
  if (node.axis !== axis) return open.flatMap((child) => facing(child, axis, end));
  const child = end === "start" ? open[0] : open.at(-1);
  return child ? facing(child, axis, end) : [];
}

const onlyThread = (list: Leaf[]) => list.length > 0 && list.every((leaf) => leaf.id === THREAD);

const flat = (axis: Axis) => (axis === "row" ? { width: 0 } : { height: 0 });

const along = (axis: Axis, box: Box, at: number, length: number): Box =>
  axis === "row" ? { ...box, x: at, width: length } : { ...box, y: at, height: length };

export function arrange(
  layout: Layout,
  width: number,
  height: number,
  expanded: string | null = null,
): Arrangement {
  const { sidebar, fill } = layout;
  const sidebarWidth = clamp(sidebar.size, SIDEBAR_WIDTH.min, SIDEBAR_WIDTH.max);
  const shown = sidebar.open ? sidebarWidth : 0;
  const onLeft = sidebar.side === "left";
  const area: Box = { x: onLeft ? shown : 0, y: 0, width: width - shown, height };
  const panes: Record<string, Placed> = {};
  const splitters: Splitter[] = [];
  const sizes: Record<string, number> = {};

  const shut = (path: number[], i: number, axis: Axis, box: Box, folded: Axis, quiet: boolean) =>
    splitters.push({
      key: [...path, i].join("."),
      open: false,
      folded,
      target: [...path, i],
      axis,
      box,
      value: 0,
      min: 0,
      max: 0,
      toward: 1,
      quiet,
    });
  const isQuiet = (before: PaneNode, after: PaneNode, axis: Axis) =>
    onlyThread(facing(before, axis, "end")) || onlyThread(facing(after, axis, "start"));

  /** The edges inside a hidden node fold with it. */
  const shutInside = (node: PaneNode, box: Box, path: number[], axis: Axis) => {
    if (!isSplit(node)) return;
    node.children.forEach((child, i) => {
      if (i > 0) shut(path, i, node.axis, { ...box, ...flat(node.axis) }, axis, false);
      shutInside(child, box, [...path, i], axis);
    });
  };

  const hide = (node: PaneNode, box: Box, axis: Axis, anchor: Anchor) => {
    const size = Math.max(node.size, TOOLS_MIN[axis]);
    const content =
      axis === "row" ? { width: size, height: box.height } : { width: box.width, height: size };
    for (const leaf of leaves(node)) {
      panes[leaf.id] = { box, content, anchor, open: false, folded: axis, floating: false };
    }
  };

  const place = (
    node: PaneNode,
    box: Box,
    path: number[],
    spare: number,
    anchor: Anchor,
    floating: boolean,
  ) => {
    if (!isSplit(node)) {
      const content = { width: box.width, height: box.height };
      panes[node.id] = { box, content, anchor, open: true, folded: null, floating };
      return;
    }
    const { axis, children } = node;
    const row = axis === "row";
    const length = row ? box.width : box.height;
    const at = fillIndex(node, fill);
    const lengths = divide(node, length, row ? spare : 0, fill);
    const fillChild = children[at];
    const give = Math.max(0, (lengths[at] ?? 0) - (fillChild ? minOf(fillChild, axis) : 0));
    let start = row ? box.x : box.y;
    let before = -1;
    children.forEach((child, i) => {
      const size = lengths[i] ?? 0;
      const own: Anchor = { ...anchor, [row ? "x" : "y"]: i < at ? "end" : "start" };
      const childBox = along(axis, box, start, size);
      const edge = along(axis, box, start, 0);
      const previous = children[i - 1];
      const shutEdge = () => {
        if (previous && !floating) shut(path, i, axis, edge, axis, isQuiet(previous, child, axis));
      };
      if (!isOpen(child)) {
        hide(child, childBox, axis, own);
        shutEdge();
        if (!floating) shutInside(child, childBox, [...path, i], axis);
        return;
      }
      sizes[[...path, i].join(".")] = size;
      const last = children[before];
      if (last && !floating) {
        // The one further from the filling pane is sized; what's between only moves.
        const sized = at >= i ? before : i;
        const value = lengths[sized] ?? 0;
        const min = minOf(children[sized] ?? child, axis);
        splitters.push({
          // By its place among the children, as which one it sizes depends on what's open.
          key: [...path, i].join("."),
          open: true,
          folded: null,
          target: [...path, sized],
          axis,
          box: edge,
          value,
          min: Math.min(min, value),
          max: value + give,
          toward: sized < i ? 1 : -1,
          quiet: isQuiet(last, child, axis),
        });
      } else {
        shutEdge();
      }
      place(child, childBox, [...path, i], row && i !== at ? 0 : spare, own, floating);
      start += size;
      before = i;
    });
  };

  const spare = sidebar.open ? 0 : sidebarWidth;
  const tools = without(layout.root, (leaf) => leaf.id === THREAD);
  const compact = tools !== null && isOpen(tools) && minOf(layout.root, "row") > area.width - spare;
  const home: Anchor = { x: "start", y: "start" };
  if (compact) {
    place({ id: THREAD, size: 0 }, area, [], 0, home, false);
    const order = leaves(layout.root).filter(isOpen);
    const atStart = order.at(-1)?.id === THREAD;
    const wide = Math.min(area.width - PEEK, Math.max(minOf(tools, "row"), DOCK_SIZE.row));
    const x = atStart ? area.x : area.x + area.width - wide;
    place(
      tools,
      { ...area, x, width: wide },
      [],
      0,
      { x: atStart ? "end" : "start", y: "start" },
      true,
    );
  } else {
    place(layout.root, area, [], spare, home, false);
  }

  const big = expanded ? panes[expanded] : undefined;
  if (expanded && big?.open) {
    panes[expanded] = {
      ...big,
      box: area,
      content: { width: area.width, height: area.height },
      floating: true,
    };
    // They stay where they are until the pane covers them.
    for (const splitter of splitters) splitter.open = false;
  }

  const edge = onLeft ? 0 : width;
  panes[SIDEBAR] = {
    box: { x: onLeft ? 0 : width - shown, y: 0, width: shown, height },
    content: { width: sidebarWidth, height },
    anchor: { x: onLeft ? "end" : "start", y: "start" },
    open: sidebar.open,
    folded: sidebar.open ? null : "row",
    floating: false,
  };
  splitters.push({
    key: SIDEBAR,
    open: sidebar.open,
    folded: sidebar.open ? null : "row",
    target: SIDEBAR,
    axis: "row",
    box: { x: Math.abs(edge - shown), y: 0, width: 0, height },
    value: sidebarWidth,
    min: SIDEBAR_WIDTH.min,
    max: SIDEBAR_WIDTH.max,
    toward: onLeft ? 1 : -1,
    quiet: onlyThread(facing(layout.root, "row", onLeft ? "start" : "end")),
  });
  return { width, height, area, panes, splitters, sizes, compact };
}
