import { Button } from "@nok/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import {
  EyeOff,
  GripVertical,
  LayoutPanelLeft,
  type LucideIcon,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Square,
} from "lucide-react";
import { useState } from "react";
import type { DockItem } from "@/lib/dock";
import type { Side, Tool, ToolPane } from "@/lib/layout";
import { itemName, pressToDock } from "@/state/dock-drag";
import { moveTo, showPane, useLayout } from "@/state/layout";
import { openSettings } from "@/state/ui";
import { nothingOpen } from "@/state/workbench";

const PLACES: { side: Side | "center"; label: string; icon: LucideIcon }[] = [
  { side: "left", label: "Left", icon: PanelLeft },
  { side: "center", label: "Middle", icon: Square },
  { side: "right", label: "Right", icon: PanelRight },
  { side: "top", label: "Top", icon: PanelTop },
  { side: "bottom", label: "Bottom", icon: PanelBottom },
];

/** A pane's handle: drag it to move the pane, or press it for the places the open tab can go. */
export function PaneMenu({ pane, tool }: { pane: ToolPane; tool: Tool | undefined }) {
  const [open, setOpen] = useState(false);
  const fills = useLayout((s) => s.current.fill === pane.id);
  const item: DockItem = tool && pane.tools.length > 1 ? { tool } : { pane: pane.id };
  const whole = "pane" in item;
  return (
    <DropdownMenu
      open={open}
      // The press also starts a drag, so it's the click that opens the menu.
      onOpenChange={(next, { reason }) => reason !== "trigger-press" && setOpen(next)}
    >
      <DropdownMenuTrigger
        render={
          <Button
            variant="quiet"
            size="icon-sm"
            aria-label="Move pane"
            title="Drag to move this pane, or press for places"
            className="cursor-grab"
            onPointerDown={(e) => pressToDock(e, { pane: pane.id })}
            onClick={() => setOpen(!open)}
          >
            <GripVertical className="size-4" strokeWidth={1.75} />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Move {itemName(item)}</DropdownMenuLabel>
          {PLACES.map(({ side, label, icon: Icon }) => (
            <DropdownMenuItem
              key={side}
              disabled={side === "center" && whole && fills}
              onClick={() => moveTo(item, side, nothingOpen)}
            >
              <Icon /> {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => showPane(pane.id, false)}>
          <EyeOff /> Hide pane
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openSettings("layout")}>
          <LayoutPanelLeft /> Layouts
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
