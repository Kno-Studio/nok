import { cn } from "cn";
import type * as React from "react";

const LANE = 12;
const ROW = 28;
/** Lanes past this are cut off, so the message keeps its room. */
const MAX_LANES = 10;

const COLORS = [
  { line: "stroke-tint-look", dot: "fill-tint-look", ref: "bg-tint-look/15 text-tint-look" },
  { line: "stroke-tint-edit", dot: "fill-tint-edit", ref: "bg-tint-edit/15 text-tint-edit" },
  { line: "stroke-tint-run", dot: "fill-tint-run", ref: "bg-tint-run/15 text-tint-run" },
  { line: "stroke-add-fg", dot: "fill-add-fg", ref: "bg-add-fg/15 text-add-fg" },
  { line: "stroke-del-fg", dot: "fill-del-fg", ref: "bg-del-fg/15 text-del-fg" },
] as const;

/** How many lines side by side can have a colour of their own. */
const LANE_COLORS = COLORS.length;

const colorOf = (color: number) => COLORS[color % COLORS.length] ?? COLORS[0];
const x = (lane: number) => lane * LANE + LANE / 2;
const width = (lanes: number) => Math.min(lanes, MAX_LANES) * LANE;

export interface CommitLine {
  part: "through" | "in" | "out";
  from: number;
  to: number;
  color: number;
}

function path({ part, from, to }: CommitLine) {
  const top = part === "out" ? ROW / 2 : 0;
  const bottom = part === "in" ? ROW / 2 : ROW;
  const mid = (top + bottom) / 2;
  return `M${x(from)} ${top}C${x(from)} ${mid} ${x(to)} ${mid} ${x(to)} ${bottom}`;
}

/** A commit on one line: its place in the graph, what it says, and what points at it. */
function CommitRow({
  lane,
  color,
  lanes,
  lines,
  merge = false,
  head = false,
  refs,
  trailing,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"button">, "color"> & {
  lane: number;
  color: number;
  lanes: number;
  lines: CommitLine[];
  merge?: boolean;
  /** Checked out. */
  head?: boolean;
  refs?: React.ReactNode;
  trailing?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      data-slot="commit-row"
      className={cn(
        "flex h-row w-full min-w-0 shrink-0 items-center gap-2 rounded-control px-2 text-left text-sm outline-none transition-colors hover:bg-hover focus-visible:bg-hover aria-expanded:bg-hover",
        className,
      )}
      {...props}
    >
      <svg
        aria-hidden="true"
        width={width(lanes)}
        height={ROW}
        className="shrink-0 fill-none"
        strokeWidth={1.5}
      >
        {lines.map((line) => (
          <path
            key={`${line.part}${line.from}-${line.to}`}
            d={path(line)}
            className={colorOf(line.color).line}
          />
        ))}
        <circle
          cx={x(lane)}
          cy={ROW / 2}
          r={head ? 4.5 : 3.5}
          className={cn(colorOf(color).line, merge || head ? "fill-raised" : colorOf(color).dot)}
        />
        {merge && !head && (
          <circle cx={x(lane)} cy={ROW / 2} r={1.25} className={colorOf(color).dot} />
        )}
      </svg>
      <span className={cn("min-w-0 flex-1 truncate", head ? "font-medium text-fg" : "text-fg-2")}>
        {children}
      </span>
      {refs}
      {trailing}
    </button>
  );
}

/** What a commit opens to. The graph's lines run on beside it. */
function CommitPanel({
  below,
  lanes,
  className,
  children,
}: {
  below: { lane: number; color: number }[];
  lanes: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div data-slot="commit-panel" className={cn("flex min-w-0 shrink-0 gap-2 px-2", className)}>
      <div className="relative shrink-0" style={{ width: width(lanes) }}>
        <svg aria-hidden="true" className="absolute inset-0 size-full">
          {below.map(({ lane, color }) => (
            <line
              key={lane}
              x1={x(lane)}
              x2={x(lane)}
              y1="0"
              y2="100%"
              strokeWidth={1.5}
              className={colorOf(color).line}
            />
          ))}
        </svg>
      </div>
      <div className="min-w-0 flex-1 py-2">{children}</div>
    </div>
  );
}

/** A branch or tag, in the colour of its line. */
function CommitRef({
  color,
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "color"> & { color: number }) {
  return (
    <span
      data-slot="commit-ref"
      className={cn(
        "flex h-5 max-w-40 min-w-0 shrink-0 items-center gap-1 rounded-full px-2 text-xs [&_svg]:size-3 [&_svg]:shrink-0",
        colorOf(color).ref,
        className,
      )}
      {...props}
    />
  );
}

export { CommitPanel, CommitRef, CommitRow, LANE_COLORS };
