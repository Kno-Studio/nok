import { cn } from "cn";
import type { PointerEvent, ReactNode } from "react";

export interface MapPane {
  id: string;
  kind: "sidebar" | "thread" | "tools";
  /** In shares of the window, 0 to 1. */
  x: number;
  y: number;
  width: number;
  height: number;
  content?: ReactNode;
}

const share = (n: number) => `${n * 100}%`;

/** The window's panes in miniature, on the surfaces they have in the app. */
function LayoutMap({ panes, className }: { panes: MapPane[]; className?: string }) {
  return (
    <span
      data-slot="layout-map"
      className={cn(
        "relative block overflow-hidden rounded-row bg-canvas ring-1 ring-line",
        className,
      )}
    >
      {panes.map(({ id, kind, x, y, width, height, content }) => (
        <span
          key={id}
          data-kind={kind}
          style={{ left: share(x), top: share(y), width: share(width), height: share(height) }}
          className="absolute p-px transition-[left,top,width,height] duration-200 ease-out"
        >
          <span
            className={cn(
              "flex size-full overflow-hidden rounded-control",
              kind === "thread" ? "bg-canvas" : kind === "tools" ? "bg-hover" : "bg-raised",
            )}
          >
            {content}
          </span>
        </span>
      ))}
    </span>
  );
}

/** The sidebar and the thread as a few lines, for a small `LayoutMap`. */
function MapLines({ kind }: { kind: "sidebar" | "thread" }) {
  return kind === "sidebar" ? (
    <span className="flex size-full flex-col gap-1 p-1.5">
      <span className="h-0.5 w-full rounded-full bg-fg-3" />
      <span className="h-0.5 w-2/3 rounded-full bg-fg-4" />
      <span className="h-0.5 w-4/5 rounded-full bg-fg-4" />
    </span>
  ) : (
    <span className="flex size-full flex-col gap-1 p-1.5">
      <span className="h-0.5 w-3/4 rounded-full bg-fg" />
      <span className="h-0.5 w-1/2 rounded-full bg-fg-3" />
      <span className="mt-auto h-1.5 w-full rounded-full bg-selected" />
    </span>
  );
}

/** What a pane holds, as small icons for a small `LayoutMap`. */
function MapIcons({ children }: { children: ReactNode }) {
  return (
    <span className="flex size-full flex-wrap content-center-safe items-center justify-center gap-1 overflow-hidden p-1 text-fg-3 [&_svg]:size-2.5">
      {children}
    </span>
  );
}

type Press = (e: PointerEvent<HTMLElement>) => void;

/** A pane on a `LayoutMap` big enough to rearrange: drag the tile, or one of the items on it. */
function MapTile({
  icon,
  label,
  action,
  items = [],
  dimmed = false,
  onPointerDown,
}: {
  icon?: ReactNode;
  label: string;
  action?: ReactNode;
  items?: { id: string; label: string; icon: ReactNode; onPointerDown: Press }[];
  /** Hidden for now. */
  dimmed?: boolean;
  onPointerDown?: Press;
}) {
  return (
    <span
      data-slot="map-tile"
      onPointerDown={onPointerDown}
      className={cn(
        "flex size-full min-w-0 touch-none flex-col gap-1 p-1.5 text-xs text-fg-2 select-none [&_svg]:size-3.5 [&_svg]:shrink-0",
        onPointerDown && "cursor-grab",
      )}
    >
      <span className="flex min-h-control min-w-0 items-center gap-1.5">
        {icon}
        <span className={cn("min-w-0 flex-1 truncate font-semibold", dimmed && "text-fg-4")}>
          {label}
        </span>
        {/* Pressing the action isn't the start of a drag. */}
        <span onPointerDown={(e) => e.stopPropagation()}>{action}</span>
      </span>
      {items.length > 0 && (
        <span className={cn("flex flex-wrap gap-1 overflow-hidden", dimmed && "opacity-40")}>
          {items.map((item) => (
            <span
              key={item.id}
              title={item.label}
              onPointerDown={(e) => {
                e.stopPropagation();
                item.onPointerDown(e);
              }}
              className="flex h-6 max-w-full cursor-grab items-center gap-1 rounded-control bg-raised px-1.5 hover:bg-selected hover:text-fg"
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

/** One layout out of several, each shown as a small map. Choosing the current one sets it again. */
function LayoutPicker({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: string; name: string; panes: MapPane[]; action?: ReactNode }[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <ul
      data-slot="layout-picker"
      aria-label={label}
      className="grid grid-cols-[repeat(auto-fill,minmax(--spacing(36),1fr))] gap-3"
    >
      {options.map(({ id, name, panes, action }) => (
        <li key={id} className="group/item relative min-w-0">
          <button
            type="button"
            aria-pressed={id === value}
            onClick={() => onChange(id)}
            className="group/layout flex w-full flex-col gap-1.5 text-xs text-fg-3 outline-none hover:text-fg aria-pressed:font-semibold aria-pressed:text-fg"
          >
            <span className="rounded-panel p-0.5 ring-2 ring-transparent group-focus-visible/layout:ring-line-strong group-aria-pressed/layout:ring-ink">
              <LayoutMap panes={panes} className="aspect-16/10" />
            </span>
            <span className={cn("w-full truncate text-center", action !== undefined && "px-6")}>
              {name}
            </span>
          </button>
          {action && <span className="absolute right-0 -bottom-1">{action}</span>}
        </li>
      ))}
    </ul>
  );
}

export { LayoutMap, LayoutPicker, MapIcons, MapLines, MapTile };
