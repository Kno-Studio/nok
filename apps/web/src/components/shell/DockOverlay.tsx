import { DropPreview } from "@nok/ui/components/pane";
import { createPortal } from "react-dom";
import { TOOL_INFO } from "@/lib/tools";
import { itemName, useDockDrag } from "@/state/dock-drag";

/** While a pane is dragged: under the pointer its name and place, and a preview there. */
export function DockOverlay() {
  const drag = useDockDrag();
  if (!drag) return null;
  const { item, x, y, drop, crowded } = drag;
  const Icon = "tool" in item ? TOOL_INFO[item.tool].icon : null;
  return createPortal(
    <div data-dock-drag="" className="fixed inset-0 z-50 cursor-grabbing select-none">
      {drop && <DropPreview box={drop.box} />}
      <span
        style={{ left: x, top: y }}
        className="pointer-events-none absolute mt-3 ml-3 flex h-row items-center gap-2 rounded-row glass px-2.5 text-sm whitespace-nowrap text-fg shadow-float"
      >
        {Icon && <Icon className="size-4 text-fg-3" strokeWidth={1.75} />}
        {itemName(item)}
        {(drop || crowded) && (
          <span className="text-fg-3">{drop ? drop.label : "No room there"}</span>
        )}
      </span>
    </div>,
    document.body,
  );
}
