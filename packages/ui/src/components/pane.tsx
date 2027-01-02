import { cn } from "cn";
import { type ReactNode, useRef, useState } from "react";

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const toStyle = ({ x, y, width, height }: Box) => ({ left: x, top: y, width, height });

/**
 * A pane at a place in the window. Its content is laid out at `content` size from the first frame,
 * so nothing inside reflows while the pane slides, and it stays mounted once opened, so it comes
 * back as it was.
 */
function Pane({
  box,
  content,
  anchor = { x: "start", y: "start" },
  open = true,
  covered = false,
  sliding = false,
  floating = false,
  className,
  children,
}: {
  box: Box;
  /** Left out for content that follows the pane as it slides. */
  content?: { width: number; height: number };
  /** The side the content holds on to. */
  anchor?: { x: "start" | "end"; y: "start" | "end" };
  open?: boolean;
  /** Behind a pane that takes the whole window. */
  covered?: boolean;
  sliding?: boolean;
  floating?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [used, setUsed] = useState(open);
  if (open && !used) setUsed(true);
  return (
    <div
      inert={!open || covered}
      data-slot="pane"
      data-state={open ? "open" : "closed"}
      style={toStyle(box)}
      className={cn(
        "absolute overflow-hidden",
        // Visible from the first frame when opening, so a field inside can take focus at once.
        sliding && "duration-200 ease-out",
        sliding &&
          (open && !covered
            ? "transition-[left,top,width,height]"
            : "transition-[left,top,width,height,visibility]"),
        (!open || covered) && "invisible",
        floating && "z-20 shadow-float",
        className,
      )}
    >
      <div
        style={content}
        className={cn(
          "absolute",
          content
            ? [anchor.x === "end" ? "right-0" : "left-0", anchor.y === "end" ? "bottom-0" : "top-0"]
            : "inset-0",
        )}
      >
        {used && children}
      </div>
    </div>
  );
}

const STEP = 16;

/** The edge between two panes: drag it, use the arrow keys, or double-click for the default. */
function PaneEdge({
  label,
  axis,
  box,
  value,
  min,
  max,
  toward,
  open = true,
  quiet = false,
  sliding = false,
  onResize,
  onReset,
}: {
  label: string;
  /** `row` when the panes are side by side. */
  axis: "row" | "column";
  box: Box;
  value: number;
  min: number;
  max: number;
  /** Whether moving right or down makes the sized pane bigger. */
  toward: 1 | -1;
  /** Once shut it hides, after sliding along with its pane. */
  open?: boolean;
  /** The panes differ in surface, so only flat themes draw a line. */
  quiet?: boolean;
  sliding?: boolean;
  onResize: (size: number) => void;
  onReset: () => void;
}) {
  const drag = useRef<{ at: number; value: number } | null>(null);
  const row = axis === "row";
  const resize = (next: number) => onResize(Math.round(Math.min(max, Math.max(min, next))));
  return (
    // biome-ignore lint/a11y/useSemanticElements: a focusable splitter, which <hr> isn't.
    <div
      role="separator"
      inert={!open}
      data-slot="pane-edge"
      data-state={open ? "open" : "closed"}
      aria-orientation={row ? "vertical" : "horizontal"}
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      style={toStyle(box)}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { at: row ? e.clientX : e.clientY, value };
      }}
      onPointerMove={(e) => {
        const from = drag.current;
        if (from) resize(from.value + ((row ? e.clientX : e.clientY) - from.at) * toward);
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        const [less, more] = row ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
        if (e.key === more) resize(value + STEP * toward);
        else if (e.key === less) resize(value - STEP * toward);
        else return;
        e.preventDefault();
      }}
      className={cn(
        "group/edge app-no-drag absolute z-10 touch-none outline-none",
        // The line has no width of its own, so the part that takes the pointer sticks out.
        "before:absolute after:absolute after:transition-colors hover:after:bg-line-strong focus-visible:after:bg-line-strong active:after:bg-line-strong",
        row
          ? "cursor-col-resize before:inset-y-0 before:-left-1 before:w-2 after:inset-y-0 after:-left-px after:w-0.5"
          : "cursor-row-resize before:inset-x-0 before:-top-1 before:h-2 after:inset-x-0 after:-top-px after:h-0.5",
        sliding && "duration-200 ease-out",
        sliding &&
          (open
            ? "transition-[left,top,width,height]"
            : "transition-[left,top,width,height,visibility]"),
        !open && "invisible",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute",
          quiet ? "bg-edge" : "bg-line",
          row ? "inset-y-0 left-0 w-px" : "inset-x-0 top-0 h-px",
        )}
      />
    </div>
  );
}

/** Where a dragged pane would land. */
function DropPreview({ box }: { box: Box }) {
  return (
    <div
      data-slot="drop-preview"
      style={toStyle(box)}
      className="pointer-events-none absolute animate-in p-1 transition-[left,top,width,height] duration-150 ease-out fade-in-0"
    >
      <div className="size-full rounded-row bg-ink/10 ring-2 ring-ink/50 ring-inset" />
    </div>
  );
}

export { DropPreview, Pane, PaneEdge };
