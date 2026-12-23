import { cn } from "cn";
import { type ReactNode, useRef, useState } from "react";

interface SidePaneProps {
  side: "left" | "right";
  open: boolean;
  width: number;
  min: number;
  max: number;
  onResize: (width: number) => void;
  /** Double-clicking the edge asks for the default width. */
  onReset: () => void;
  /** Floats over the main pane instead of taking room from it. */
  overlay?: boolean;
  label: string;
  children: ReactNode;
}

const STEP = 16;

/**
 * A resizable pane that slides in and out at the window's edge. Its content keeps its width while
 * it slides, so nothing inside reflows, and stays mounted once opened, so it comes back as it was.
 */
function SidePane({
  side,
  open,
  width,
  min,
  max,
  onResize,
  onReset,
  overlay = false,
  label,
  children,
}: SidePaneProps) {
  const [used, setUsed] = useState(open);
  // Only toggling slides. Dragging the edge or resizing the window applies at once.
  const [sliding, setSliding] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    setSliding(true);
    if (open) setUsed(true);
  }

  const drag = useRef<{ x: number; width: number } | null>(null);
  const toward = side === "left" ? 1 : -1;
  const resize = (next: number) => onResize(Math.round(Math.min(max, Math.max(min, next))));

  return (
    <div
      inert={!open}
      data-slot="side-pane"
      data-state={open ? "open" : "closed"}
      style={{ width: open ? width : 0 }}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && e.propertyName === "width") setSliding(false);
      }}
      className={cn(
        "relative h-full shrink-0 overflow-hidden",
        sliding && "duration-200 ease-out",
        // Visible from the first frame when opening, so a field inside can take focus at once.
        sliding && (open ? "transition-[width]" : "transition-[width,visibility]"),
        !open && "invisible",
        overlay && "absolute inset-y-0 z-20",
        overlay && (side === "left" ? "left-0" : "right-0"),
        overlay && open && "shadow-float",
      )}
    >
      <div
        style={{ width }}
        className={cn("absolute inset-y-0", side === "left" ? "right-0" : "left-0")}
      >
        {used && children}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-0 z-10 w-px bg-edge",
            side === "left" ? "right-0" : "left-0",
          )}
        />
        {/* biome-ignore lint/a11y/useSemanticElements: a focusable splitter, which <hr> isn't. */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={`Resize ${label}`}
          aria-valuenow={width}
          aria-valuemin={min}
          aria-valuemax={max}
          tabIndex={0}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, width };
          }}
          onPointerMove={(e) => {
            const from = drag.current;
            if (from) resize(from.width + (e.clientX - from.x) * toward);
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onDoubleClick={onReset}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") resize(width + STEP * toward);
            else if (e.key === "ArrowLeft") resize(width - STEP * toward);
            else return;
            e.preventDefault();
          }}
          className={cn(
            "app-no-drag absolute inset-y-0 z-20 w-2 cursor-col-resize touch-none outline-none after:absolute after:inset-y-0 after:w-0.5 after:transition-colors hover:after:bg-line-strong focus-visible:after:bg-line-strong active:after:bg-line-strong",
            side === "left" ? "right-0 after:right-0" : "left-0 after:left-0",
          )}
        />
      </div>
    </div>
  );
}

export { SidePane };
