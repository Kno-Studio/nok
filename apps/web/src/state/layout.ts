import { toast } from "@nok/ui/components/sonner";
import { type Arrangement, arrange, DOCK_SIZE, SIDEBAR_WIDTH, type Splitter } from "@/lib/arrange";
import { type DockItem, type DockTarget, dock, wholePane } from "@/lib/dock";
import {
  isSplit,
  type Layout,
  mendLayout,
  type PaneNode,
  paneById,
  paneOf,
  resize,
  SIDEBAR,
  type Side,
  setOpen,
  shapeOf,
  THREAD,
  type Tool,
  toolPanes,
} from "@/lib/layout";
import { type LayoutPreset, PRESETS } from "@/lib/layout-presets";
import { createStore, readJson, useStore, writeJson } from "@/lib/store";

interface LayoutState {
  current: Layout;
  /** The preset the panes were last set from, until one is moved. */
  presetId: string | null;
  /** The user's own presets. */
  saved: LayoutPreset[];
  /** The pane that covers the others. */
  expanded: string | null;
  /** What toggling the workbench brings back. */
  reopen: string[];
}

const KEY = "nok.layout";
const SAVED_KEY = "nok.layoutPresets";

/** Where the panes were before layouts, when each was a setting of its own. */
function fromOldSettings(): Pick<LayoutState, "current" | "presetId"> {
  const [classic] = PRESETS;
  const widths = readJson<{ sidebar?: number; workbench?: number }>("nok.paneWidths", {});
  const { sidebarSide } = readJson<{ sidebarSide?: "left" | "right" }>("nok.appearance", {});
  const open = readJson("nok.workbench", false);
  const base = setOpen(classic.layout, () => open);
  // The classic layout is the thread, then the tools.
  const root = resize(base.root, [1], widths.workbench ?? DOCK_SIZE.row);
  const side = sidebarSide === "right" ? "right" : "left";
  return {
    presetId: classic.id,
    current: {
      ...base,
      root: side === "right" ? mirrored(root) : root,
      sidebar: {
        side,
        open: readJson("nok.sidebar", true),
        size: widths.sidebar ?? SIDEBAR_WIDTH.initial,
      },
    },
  };
}

function mirrored(node: PaneNode): PaneNode {
  if (!isSplit(node)) return node;
  const children = node.children.map(mirrored);
  return { ...node, children: node.axis === "row" ? children.reverse() : children };
}

function read(): LayoutState {
  const stored = readJson<Partial<LayoutState>>(KEY, {});
  const current = mendLayout(stored.current);
  const saved = readJson<LayoutPreset[]>(SAVED_KEY, []).flatMap((preset) => {
    const layout = mendLayout(preset.layout);
    return layout ? [{ id: preset.id, name: preset.name, layout }] : [];
  });
  return {
    ...(current ? { current, presetId: stored.presetId ?? null } : fromOldSettings()),
    expanded: stored.expanded ?? null,
    reopen: stored.reopen ?? [],
    saved,
  };
}

const store = createStore<LayoutState>(read());

export const useLayout = <S>(select: (s: LayoutState) => S) => useStore(store, select);
export const getLayout = () => store.get().current;

function save(patch: Partial<LayoutState>) {
  store.set(patch);
  const { saved, ...rest } = store.get();
  writeJson(KEY, rest);
  if (patch.saved) writeJson(SAVED_KEY, saved);
}

/** Moves panes. The chosen preset stays chosen only while the panes are where it put them. */
function rearrange(current: Layout) {
  const { presetId, current: was } = store.get();
  const same = shapeOf(was) === shapeOf(current);
  save({ current, presetId: same ? presetId : null, expanded: null });
}

export function applyPreset(preset: LayoutPreset) {
  save({ current: preset.layout, presetId: preset.id, expanded: null, reopen: [] });
}

export function savePreset(name: string) {
  const { saved, current } = store.get();
  const preset = { id: `own-${crypto.randomUUID()}`, name, layout: current };
  save({ saved: [...saved, preset], presetId: preset.id });
}

/** Changes one of the user's presets. */
export function editPreset(id: string, patch: Partial<Pick<LayoutPreset, "name" | "layout">>) {
  const saved = store.get().saved.map((p) => (p.id === id ? { ...p, ...patch } : p));
  save(patch.layout ? { saved, presetId: id } : { saved });
}

/** Deletes one of the user's presets, and returns how to bring it back. */
export function deletePreset(id: string): () => void {
  const { saved, presetId } = store.get();
  const at = saved.findIndex((p) => p.id === id);
  const preset = saved[at];
  save({ saved: saved.filter((p) => p.id !== id), presetId: presetId === id ? null : presetId });
  return () => {
    if (preset) save({ saved: store.get().saved.toSpliced(at, 0, preset) });
  };
}

const setSidebar = (patch: Partial<Layout["sidebar"]>) => {
  const { current } = store.get();
  return { ...current, sidebar: { ...current.sidebar, ...patch } };
};

export const toggleSidebar = () =>
  save({ current: setSidebar({ open: !getLayout().sidebar.open }) });

/** Moves the sidebar across, and turns the other panes around with it. */
export function setSidebarSide(side: "left" | "right") {
  const next = setSidebar({ side });
  if (side !== getLayout().sidebar.side) rearrange({ ...next, root: mirrored(next.root) });
}

/** Drags a splitter, or puts back the default size. */
export function setSize({ target, axis }: Splitter, size?: number) {
  const { current } = store.get();
  if (target === SIDEBAR) {
    save({ current: setSidebar({ size: size ?? SIDEBAR_WIDTH.initial }) });
    return;
  }
  save({ current: { ...current, root: resize(current.root, target, size ?? DOCK_SIZE[axis]) } });
}

export function showPane(id: string, open = true) {
  const { current, expanded } = store.get();
  if (paneById(current, id)?.open === open) return;
  save({
    current: setOpen(current, (pane) => (pane.id === id ? open : pane.open)),
    expanded: open || expanded !== id ? expanded : null,
  });
}

/** Opens the pane a tool lives in, over an expanded one if need be. */
export function showTool(tool: Tool) {
  const pane = paneOf(getLayout(), tool);
  if (!pane) return;
  showPane(pane.id);
  const { expanded } = store.get();
  if (expanded && expanded !== pane.id) save({ expanded: null });
}

export const anyPaneOpen = () => toolPanes(getLayout()).some((pane) => pane.open);

/** Hides every tool pane, or brings back the ones that were hidden together. */
export function togglePanes() {
  const { current, reopen } = store.get();
  const panes = toolPanes(current);
  const open = panes.filter((pane) => pane.open).map((pane) => pane.id);
  if (open.length > 0) {
    save({ current: setOpen(current, () => false), reopen: open });
    return;
  }
  const back = panes.filter((pane) => reopen.includes(pane.id));
  const ids = new Set((back.length > 0 ? back : panes).map((pane) => pane.id));
  save({ current: setOpen(current, (pane) => ids.has(pane.id)) });
}

export const setExpanded = (expanded: string | null) => save({ expanded });

/** Docks an item, and hides the pane it left when `empties` says nothing shows there now. */
export function moveItem(
  item: DockItem,
  target: DockTarget,
  now: Arrangement,
  empties?: (tools: Tool[]) => boolean,
): string | null {
  const { current } = store.get();
  const left = "tool" in item && !wholePane(current, item) ? paneOf(current, item.tool)?.id : null;
  const moved = dock(current, item, target, now);
  if (!moved) return null;
  const old = left ? paneById(moved.layout, left) : undefined;
  rearrange(
    old && empties?.(old.tools)
      ? setOpen(moved.layout, (pane) => pane.open && pane.id !== old.id)
      : moved.layout,
  );
  return moved.pane;
}

export const arrangeWindow = (layout = getLayout()) =>
  arrange(layout, window.innerWidth, window.innerHeight);

/** Docks at an edge of the window, or in the middle in the thread's place. */
export function moveTo(
  item: DockItem,
  side: Side | "center",
  empties?: (tools: Tool[]) => boolean,
): void {
  const target: DockTarget = side === "center" ? { pane: THREAD, side } : { edge: side };
  const now = arrangeWindow();
  const next = dock(getLayout(), item, target, now);
  if (!next) return;
  if (arrangeWindow(next.layout).compact && !now.compact) {
    toast("No room there. Make the window wider, or hide a pane first.");
    return;
  }
  moveItem(item, target, now, empties);
}
