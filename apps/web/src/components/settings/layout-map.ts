import type { MapPane } from "@nok/ui/components/layout-picker";
import { type Arrangement, arrange } from "@/lib/arrange";
import { type Layout, SIDEBAR, THREAD } from "@/lib/layout";

/** The window that small maps are drawn for, so every preset is seen at the same size. */
const WINDOW = { width: 1440, height: 900 };

export const arrangePreview = (layout: Layout) => arrange(layout, WINDOW.width, WINDOW.height);

const kindOf = (id: string): MapPane["kind"] => (id === SIDEBAR || id === THREAD ? id : "tools");

/** The showing panes, in shares of the window. */
export const mapPanes = ({ panes, width, height }: Arrangement): MapPane[] =>
  Object.entries(panes).flatMap(([id, { box, open }]) =>
    open
      ? [
          {
            id,
            kind: kindOf(id),
            x: box.x / width,
            y: box.y / height,
            width: box.width / width,
            height: box.height / height,
          },
        ]
      : [],
  );
