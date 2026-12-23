import { cn } from "cn";
import type * as React from "react";

/** A grey stand-in for something on its way, with light passing over it. */
function Skeleton({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="skeleton"
      aria-hidden="true"
      className={cn(
        "block animate-shimmer rounded-control bg-shimmer bg-size-[200%_100%]",
        className,
      )}
      {...props}
    />
  );
}

/** Uneven on purpose, so a list of them reads as text. */
const WIDTHS = ["w-3/5", "w-2/5", "w-1/2", "w-2/3", "w-1/3", "w-3/4"] as const;
const width = (i: number) => WIDTHS[i % WIDTHS.length];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Rows of a list, the height of the real ones. */
function SkeletonRows({
  rows = 4,
  icon = false,
  meta = false,
  className,
}: {
  rows?: number;
  icon?: boolean;
  meta?: boolean;
  className?: string;
}) {
  return range(rows).map((i) => (
    <div key={i} aria-hidden="true" className={cn("flex h-row items-center gap-2 px-2", className)}>
      {icon && <Skeleton className="size-4 shrink-0" />}
      <span className="flex-1">
        <Skeleton className={cn("h-3", width(i))} />
      </span>
      {meta && <Skeleton className="h-3 w-6 shrink-0" />}
    </div>
  ));
}

/** Lines of text or code. */
function SkeletonLines({ lines = 4, className }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("flex flex-col gap-3", className)}>
      {range(lines).map((i) => (
        <Skeleton key={i} className={cn("h-3", width(i))} />
      ))}
    </div>
  );
}

/** Around skeletons. They wait a moment before they show, so a quick load doesn't flicker. */
function Loading({
  label = "Loading",
  className,
  children,
}: {
  label?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className={cn("animate-in fade-in fill-mode-backwards delay-150 duration-200", className)}
    >
      {children}
    </div>
  );
}

export { Loading, Skeleton, SkeletonLines, SkeletonRows };
