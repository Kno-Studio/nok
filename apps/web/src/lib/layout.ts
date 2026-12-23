import type { Tab } from "./workbench-tabs";

/** What a pane can hold. Each tool lives in one pane, and its tabs open there. */
export type Tool = Tab["kind"];
export type Side = "left" | "right" | "top" | "bottom";
export type Axis = "row" | "column";

export const TOOLS: Tool[] = [
  "changes",
  "files",
  "file",
  "commits",
  "pulls",
  "terminal",
  "browser",
];

export const THREAD = "thread";
export const SIDEBAR = "sidebar";

/** `size` is pixels along the parent's axis. The pane that fills the room left ignores it. */
export interface ThreadPane {
  id: typeof THREAD;
  size: number;
}
export interface ToolPane {
  id: string;
  tools: Tool[];
  open: boolean;
  size: number;
}
export interface Split {
  axis: Axis;
  children: PaneNode[];
  size: number;
}
export type Leaf = ThreadPane | ToolPane;
export type PaneNode = Leaf | Split;

export interface Layout {
  sidebar: { side: "left" | "right"; open: boolean; size: number };
  /** The pane that takes whatever room the others leave: the one “in the middle”. */
  fill: string;
  root: PaneNode;
}

export const isSplit = (node: PaneNode): node is Split => "axis" in node;
export const isToolPane = (node: PaneNode): node is ToolPane => "tools" in node;

export function leaves(node: PaneNode): Leaf[] {
  return isSplit(node) ? node.children.flatMap(leaves) : [node];
}

export const toolPanes = (layout: Layout): ToolPane[] => leaves(layout.root).filter(isToolPane);

export const paneOf = (layout: Layout, tool: Tool): ToolPane | undefined =>
  toolPanes(layout).find((pane) => pane.tools.includes(tool));

export const paneById = (layout: Layout, id: string): ToolPane | undefined =>
  toolPanes(layout).find((pane) => pane.id === id);

function mapLeaves(node: PaneNode, change: (leaf: Leaf) => Leaf): PaneNode {
  if (!isSplit(node)) return change(node);
  return { ...node, children: node.children.map((child) => mapLeaves(child, change)) };
}

/** Shows exactly the panes `open` picks. */
export function setOpen(layout: Layout, open: (pane: ToolPane) => boolean): Layout {
  const root = mapLeaves(layout.root, (leaf) =>
    isToolPane(leaf) ? { ...leaf, open: open(leaf) } : leaf,
  );
  return { ...layout, root };
}

/** Joins splits along the same axis and drops the ones with a single pane. */
export function tidy(node: PaneNode): PaneNode {
  if (!isSplit(node)) return node;
  const children = node.children
    .map(tidy)
    .flatMap((child) => (isSplit(child) && child.axis === node.axis ? child.children : [child]));
  const [only] = children;
  return children.length === 1 && only ? { ...only, size: node.size } : { ...node, children };
}

/** The tree without some leaves, or null when none is left. */
export function without(node: PaneNode, drop: (leaf: Leaf) => boolean): PaneNode | null {
  if (!isSplit(node)) return drop(node) ? null : node;
  const children = node.children
    .map((child) => without(child, drop))
    .filter((child) => child !== null);
  return children.length > 0 ? tidy({ ...node, children }) : null;
}

/** Sets the size of the node at `path`, a list of child positions from the root. */
export function resize(node: PaneNode, path: number[], size: number): PaneNode {
  const [at, ...rest] = path;
  if (at === undefined) return { ...node, size };
  if (!isSplit(node)) return node;
  return {
    ...node,
    children: node.children.map((child, i) => (i === at ? resize(child, rest, size) : child)),
  };
}

/** Which panes sit where, whatever their sizes and whether they show. */
export function shapeOf(layout: Layout): string {
  const shape = (node: PaneNode): unknown =>
    isSplit(node)
      ? { [node.axis]: node.children.map(shape) }
      : isToolPane(node)
        ? [...node.tools].sort()
        : node.id;
  const fill = paneById(layout, layout.fill)?.tools.toSorted() ?? THREAD;
  return JSON.stringify([layout.sidebar.side, fill, shape(layout.root)]);
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * Checks a stored layout. Tools it doesn't know yet join its first pane; anything that isn't one
 * thread and every tool once is refused.
 */
export function mendLayout(value: unknown): Layout | null {
  if (!isObject(value) || !isObject(value.sidebar)) return null;
  const { side, open, size } = value.sidebar;
  if ((side !== "left" && side !== "right") || typeof size !== "number") return null;

  const readNode = (node: unknown): PaneNode | null => {
    if (!isObject(node) || typeof node.size !== "number" || !Number.isFinite(node.size)) {
      return null;
    }
    if (Array.isArray(node.children)) {
      if (node.axis !== "row" && node.axis !== "column") return null;
      const children = node.children.map(readNode).filter((child) => child !== null);
      if (children.length === 0 || children.length !== node.children.length) return null;
      return { axis: node.axis, size: node.size, children };
    }
    if (node.id === THREAD) return { id: THREAD, size: node.size };
    if (typeof node.id !== "string" || node.id === SIDEBAR || !Array.isArray(node.tools)) {
      return null;
    }
    const tools = node.tools.filter((tool): tool is Tool => TOOLS.includes(tool as Tool));
    return { id: node.id, tools, open: node.open !== false, size: node.size };
  };

  const read = readNode(value.root);
  const root = read && without(read, (leaf) => isToolPane(leaf) && leaf.tools.length === 0);
  if (!root) return null;
  const all = leaves(root);
  const panes = all.filter(isToolPane);
  const tools = panes.flatMap((pane) => pane.tools);
  const first = panes[0];
  if (!first || all.length !== panes.length + 1) return null;
  if (new Set(all.map((leaf) => leaf.id)).size !== all.length) return null;
  if (new Set(tools).size !== tools.length) return null;

  const missing = TOOLS.filter((tool) => !tools.includes(tool));
  return {
    sidebar: { side, open: open !== false, size },
    fill: all.some((leaf) => leaf.id === value.fill) ? (value.fill as string) : THREAD,
    root: mapLeaves(root, (leaf) =>
      isToolPane(leaf) && leaf.id === first.id
        ? { ...leaf, tools: [...leaf.tools, ...missing] }
        : leaf,
    ),
  };
}
