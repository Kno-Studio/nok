import { useEffect, useState } from "react";
import { type Layout, shapeOf, toolPanes } from "@/lib/layout";

const SLIDE_MS = 240;

/**
 * Whether panes are on their way to a new place. Only opening, closing and moving them slides;
 * dragging an edge or resizing the window applies at once.
 */
export function usePanesSliding(layout: Layout, expanded: string | null): boolean {
  const open = toolPanes(layout).filter((pane) => pane.open);
  const key = [
    shapeOf(layout),
    layout.sidebar.open,
    expanded,
    ...open.map((pane) => pane.id).sort(),
  ].join();
  const [seen, setSeen] = useState(key);
  const [sliding, setSliding] = useState(false);
  if (key !== seen) {
    setSeen(key);
    setSliding(true);
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: each change starts the wait again.
  useEffect(() => {
    if (!sliding) return;
    const timer = setTimeout(() => setSliding(false), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [sliding, key]);
  return sliding || key !== seen;
}
