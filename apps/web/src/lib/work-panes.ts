import { isSplit, type Layout, leaves, type PaneNode, THREAD, toolPanes } from "./layout";

const onlyTerminals = (layout: Layout) =>
  toolPanes(layout)
    .filter((pane) => pane.tools.every((tool) => tool === "terminal"))
    .map((pane) => pane.id);

/**
 * The panes the work shortcut shows and hides: every tool pane, but not a terminal above or below
 * the chat, which stays put and has its own shortcut. The sidebar is never one of them.
 */
export function workPanes(layout: Layout): string[] {
  const terminals = onlyTerminals(layout);
  const collect = (node: PaneNode): string[] => {
    if (!isSplit(node)) return [];
    return node.children.flatMap((child) => {
      const ids = leaves(child).map((leaf) => leaf.id);
      if (ids.includes(THREAD)) return collect(child);
      return node.axis === "column" ? ids.filter((id) => !terminals.includes(id)) : ids;
    });
  };
  return collect(layout.root);
}

/**
 * Hides the work panes that show, or brings back what was hidden. `reopen` is what was last
 * hidden, and `covered` the panes behind an expanded one.
 */
export function flipWork(
  layout: Layout,
  reopen: string[],
  covered: string[] = [],
): { show: boolean; ids: string[] } {
  const ids = workPanes(layout);
  const open = toolPanes(layout).flatMap((p) => (p.open && ids.includes(p.id) ? [p.id] : []));
  if (open.some((id) => !covered.includes(id))) return { show: false, ids: open };
  if (open.length > 0) return { show: true, ids: open };
  const back = ids.filter((id) => reopen.includes(id));
  const terminals = onlyTerminals(layout);
  // A lone terminal has its own shortcut, so this one brings the rest too.
  return { show: true, ids: back.some((id) => !terminals.includes(id)) ? back : ids };
}
