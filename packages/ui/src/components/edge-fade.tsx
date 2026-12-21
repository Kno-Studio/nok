import { cn } from "cn";
import type { ComponentProps } from "react";

/** Fades what scrolls past a pane's edge into the canvas. Goes over the scroller, under controls;
 * the lower part of the bottom one is solid, so controls there stay readable. */
function EdgeFade({
  side,
  className,
  ...props
}: ComponentProps<"div"> & { side: "top" | "bottom" }) {
  return (
    <div
      aria-hidden="true"
      data-slot="edge-fade"
      className={cn(
        "pointer-events-none absolute inset-x-0 from-canvas to-transparent",
        side === "top" ? "top-0 h-8 bg-linear-to-b" : "bottom-0 bg-linear-to-t from-40%",
        className,
      )}
      {...props}
    />
  );
}

export { EdgeFade };
