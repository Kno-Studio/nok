import { cn } from "cn";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { prefersCalm } from "../lib/motion";
import { spring } from "../lib/spring";
import {
  beginSwipe,
  type Fingers,
  letGo,
  SWIPE_GAP,
  type Swipe,
  stretch,
  swipe,
  unstretch,
} from "../lib/swipe";

interface SwipePagesProps {
  pages: { id: string; content: ReactNode }[];
  current: string;
  /** Off leaves only `current` to change the page. */
  swipeable?: boolean;
  /** Reports fingers landing on and leaving the trackpad, where that can be known. */
  onFingers?: (listener: (down: boolean) => void) => () => void;
  /** The page nearest the middle, while a swipe is still going. */
  onNear: (id: string) => void;
  /** The page a swipe came to rest on. */
  onSettle: (id: string) => void;
  className?: string;
}

/**
 * Pages side by side, moved with a two-finger swipe. They stay under the fingers, then spring to
 * a page at the speed they were let go. Touch screens keep the native scroller. Setting
 * `current` springs there too.
 */
function SwipePages({
  pages,
  current,
  swipeable = true,
  onFingers,
  onNear,
  onSettle,
  className,
}: SwipePagesProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  /** Where the pages are drawn, and the page they rest on or are springing to. */
  const drawn = useRef(0);
  const rest = useRef(0);
  const frame = useRef(0);
  const index = pages.findIndex((p) => p.id === current);
  const latest = useRef({ pages, onSettle });
  useLayoutEffect(() => {
    latest.current = { pages, onSettle };
  });

  const draw = useCallback((position: number) => {
    const el = scroller.current;
    if (!el) return;
    drawn.current = position;
    const inside = Math.min(Math.max(position, 0), latest.current.pages.length - 1);
    el.scrollLeft = inside * el.clientWidth;
    // Scrolling stops at the ends, so past them the whole scroller moves.
    el.style.translate = position === inside ? "" : `${(inside - position) * 100}%`;
  }, []);

  const springTo = useCallback(
    (page: number, speed: number, settle: boolean) => {
      const width = scroller.current?.clientWidth;
      if (!width) return;
      cancelAnimationFrame(frame.current);
      rest.current = page;
      const at = spring(drawn.current, page, speed);
      const began = performance.now();
      const step = (now: number) => {
        const t = Math.max(now - began, 0) / 1000;
        const position = at(t);
        if (!prefersCalm() && t < 1 && Math.abs(position - page) * width > 0.5) {
          draw(position);
          frame.current = requestAnimationFrame(step);
          return;
        }
        draw(page);
        const settled = latest.current.pages[page];
        if (settle && settled) latest.current.onSettle(settled.id);
      };
      frame.current = requestAnimationFrame(step);
    },
    [draw],
  );

  useLayoutEffect(() => {
    if (index < 0) return;
    if (!placed.current) {
      draw(index);
      rest.current = index;
      placed.current = true;
    } else if (rest.current !== index) springTo(index, 0, false);
  }, [index, draw, springTo]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let going: Swipe | null = null;
    let fingers: Fingers = null;
    let last = 0;
    let quiet: ReturnType<typeof setTimeout> | undefined;

    const count = () => latest.current.pages.length;
    const position = () => unstretch(drawn.current, count());
    const release = (at: number) => {
      clearTimeout(quiet);
      if (!going?.sideways) return;
      const { page, speed } = letGo(going, at, count());
      going = { ...going, spent: true };
      springTo(page, speed, true);
    };

    const onWheel = (e: WheelEvent) => {
      const width = el.clientWidth;
      if (width === 0) return;
      // Momentum has no gaps, so after one this is a mouse, which reports no fingers.
      if (fingers === "up" && e.timeStamp - last > SWIPE_GAP) fingers = null;
      last = e.timeStamp;
      const before = going;
      going = swipe(going, {
        dx: e.deltaX,
        dy: e.deltaY,
        at: e.timeStamp,
        width,
        fingers,
        position: position(),
        rest: rest.current,
      });
      // The browser only lets a whole scroll be cancelled from its first event on.
      const maybe = going.sideways === null && Math.abs(e.deltaX) >= Math.abs(e.deltaY);
      if ((going.sideways || maybe) && e.cancelable) e.preventDefault();
      if (!going.sideways || (before?.spent && going.spent)) return;
      clearTimeout(quiet);
      cancelAnimationFrame(frame.current);
      draw(stretch(going.position, count()));
      if (going.spent) release(going.at);
      else if (!fingers) quiet = setTimeout(() => release(e.timeStamp), SWIPE_GAP);
    };

    const stopListening = onFingers?.((down) => {
      if (down) {
        clearTimeout(quiet);
        fingers = "down";
        going = beginSwipe(performance.now(), position(), rest.current);
      } else if (fingers) {
        fingers = "up";
        last = performance.now();
        if (going && !going.spent) release(last);
        if (going) going = { ...going, spent: true };
      }
    });

    // Dragging the pane's edge changes the width of every page.
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame.current);
      draw(rest.current);
    });

    if (swipeable) el.addEventListener("wheel", onWheel, { passive: false });
    observer.observe(el);
    return () => {
      el.removeEventListener("wheel", onWheel);
      stopListening?.();
      observer.disconnect();
      clearTimeout(quiet);
      cancelAnimationFrame(frame.current);
    };
  }, [draw, springTo, swipeable, onFingers]);

  const pageAt = (el: HTMLElement) => Math.round(el.scrollLeft / el.clientWidth);

  return (
    <div className={cn("overflow-clip", className)}>
      <div
        ref={scroller}
        data-slot="swipe-pages"
        onScroll={(e) => {
          const page = e.target === e.currentTarget && pages[pageAt(e.currentTarget)];
          if (page) onNear(page.id);
        }}
        onTouchEnd={(e) => {
          const el = e.currentTarget;
          el.addEventListener(
            "scrollend",
            () => {
              const page = pages[pageAt(el)];
              rest.current = pageAt(el);
              drawn.current = rest.current;
              if (page) onSettle(page.id);
            },
            { once: true },
          );
        }}
        className={cn(
          "flex h-full overflow-x-hidden overflow-y-hidden overscroll-x-contain no-scrollbar",
          swipeable &&
            "pointer-coarse:snap-x pointer-coarse:snap-mandatory pointer-coarse:overflow-x-auto",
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
    </div>
  );
}

export { SwipePages };
