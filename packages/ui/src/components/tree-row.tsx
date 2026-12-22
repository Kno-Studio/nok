import { cn } from "cn";
import type * as React from "react";

/**
 * What a level of the tree draws beside a row: a line curving into it (`branch`, or `last` when
 * nothing follows it), one passing by to a row further down, or nothing.
 */
export type TreeLine = "branch" | "last" | "through" | "none";

/**
 * Drawn on a sidebar row's height plus the pixel above it, so lines meet across the gap. Each is
 * one path: the colour is see-through, and separate strokes would show where they overlap.
 */
const PATHS: Record<Exclude<TreeLine, "none">, string> = {
  branch: "M.5 0V29M.5 8.5a6 6 0 0 0 6 6H12",
  last: "M.5 0V8.5a6 6 0 0 0 6 6H12",
  through: "M.5 0V29",
};

const LEVELS = [
  { line: "left-4", row: "pl-6" },
  { line: "left-10", row: "pl-12" },
] as const;

/** A row in a tree, up to two levels deep, set in to leave room for the lines to its parent. */
function TreeRow({
  lines,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & { lines: readonly TreeLine[] }) {
  const levels = LEVELS.slice(0, lines.length);
  return (
    <div
      data-slot="tree-row"
      className={cn("relative pt-px", levels.at(-1)?.row, className)}
      {...props}
    >
      {levels.map((level, index) => {
        const line = lines[index] ?? "none";
        return (
          line !== "none" && (
            <span
              key={level.line}
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-y-0 w-3 in-data-[tree-lines=off]:hidden",
                level.line,
              )}
            >
              <svg
                viewBox="0 0 12 29"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="size-full fill-none stroke-line-strong"
              >
                <path d={PATHS[line]} />
              </svg>
            </span>
          )
        );
      })}
      {/* Above the lines, so a highlighted row covers their ends. */}
      <div className="relative">{children}</div>
    </div>
  );
}

export { TreeRow };
