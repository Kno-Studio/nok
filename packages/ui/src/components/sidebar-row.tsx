import { cn } from "cn";
import type * as React from "react";

/** A 28px sidebar row: icon, label, something trailing. Selection is a surface, never a line. */
function SidebarRow({
  icon,
  label,
  trailing,
  active = false,
  strong = false,
  className,
  ...props
}: Omit<React.ComponentProps<"button">, "children"> & {
  icon?: React.ReactNode;
  label: React.ReactNode;
  trailing?: React.ReactNode;
  active?: boolean;
  strong?: boolean;
}) {
  return (
    <button
      type="button"
      data-slot="sidebar-row"
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex h-row w-full min-w-0 items-center gap-2 rounded-row px-2 text-left text-sm text-fg-2 outline-none transition-colors hover:bg-hover hover:text-fg focus-visible:bg-hover disabled:pointer-events-none disabled:opacity-40",
        strong && "font-semibold text-fg",
        active && "bg-selected text-fg hover:bg-selected",
        className,
      )}
      {...props}
    >
      {icon && (
        <span className="flex size-4 shrink-0 items-center justify-center text-fg-3 [&_svg]:size-4">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {trailing}
    </button>
  );
}

function SidebarMeta({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="sidebar-meta"
      className={cn("shrink-0 font-mono text-xs text-fg-3", className)}
      {...props}
    />
  );
}

export { SidebarMeta, SidebarRow };
