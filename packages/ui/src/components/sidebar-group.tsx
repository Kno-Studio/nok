import { cn } from "cn";
import type * as React from "react";

/** Rows that belong together, on one rounded surface. `open` false leaves just the header row. */
function SidebarGroup({
  open = true,
  className,
  ...props
}: React.ComponentProps<"section"> & { open?: boolean }) {
  return (
    <section
      data-slot="sidebar-group"
      className={cn(
        "flex flex-col gap-px rounded-panel p-1 transition-colors",
        open &&
          "bg-group [--nok-hover:var(--nok-group-hover)] [--nok-selected:var(--nok-group-selected)]",
        className,
      )}
      {...props}
    />
  );
}

export { SidebarGroup };
