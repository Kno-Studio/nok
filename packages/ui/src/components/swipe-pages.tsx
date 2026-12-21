import { cn } from "cn";
import { type ReactNode, useLayoutEffect, useRef } from "react";

interface SwipePagesProps {
  pages: { id: string; content: ReactNode }[];
  current: string;
  /** The page nearest the middle, while a swipe is still going. */
  onNear: (id: string) => void;
  /** The page a swipe came to rest on. */
  onSettle: (id: string) => void;
  className?: string;
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Pages side by side, moved with a two-finger swipe. It is a native scroller with snap points, so
 * the trackpad's own physics apply. Setting `current` scrolls there too.
 */
function SwipePages({ pages, current, onNear, onSettle, className }: SwipePagesProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  const index = pages.findIndex((p) => p.id === current);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || index < 0) return;
    const left = index * el.clientWidth;
    if (Math.abs(el.scrollLeft - left) > 1) {
      el.scrollTo({ left, behavior: placed.current && !calm() ? "smooth" : "instant" });
    }
    placed.current = true;
  }, [index]);

  const pageAt = (el: HTMLElement) => pages[Math.round(el.scrollLeft / el.clientWidth)];

  return (
    <div
      ref={scroller}
      data-slot="swipe-pages"
      onScroll={(e) => {
        const page = e.target === e.currentTarget && pageAt(e.currentTarget);
        if (page) onNear(page.id);
      }}
      onScrollEnd={(e) => {
        const el = e.currentTarget;
        // Between pages means another scroll took over; that one will end on a page.
        const offset = el.scrollLeft % el.clientWidth;
        if (e.target !== el || Math.min(offset, el.clientWidth - offset) > 1) return;
        const page = pageAt(el);
        if (page) onSettle(page.id);
      }}
      className={cn(
        "flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain no-scrollbar",
        className,
      )}
    >
      {pages.map((page) => (
        <div
          key={page.id}
          inert={page.id !== current}
          className="h-full w-full shrink-0 snap-start snap-always"
        >
          {page.content}
        </div>
      ))}
    </div>
  );
}

export { SwipePages };
