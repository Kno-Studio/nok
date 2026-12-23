import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { positionAt, scrollFor, type Turn, turnStarts } from "@/lib/turns";

/** Clears the fade at the top edge. */
const GAP = 32;

function startsIn(el: HTMLElement): number[] {
  const origin = el.getBoundingClientRect().top - el.scrollTop;
  const tops = [...el.querySelectorAll("[data-turn]")].map(
    (turn) => turn.getBoundingClientRect().top - origin,
  );
  return turnStarts(tops, el.scrollHeight - el.clientHeight, GAP);
}

/** Which turn is being read, and a way to scroll to one. Turns are marked with `data-turn`. */
export function useTurnScroll(scroller: RefObject<HTMLElement | null>, turns: Turn[]) {
  const [position, setPosition] = useState(0);
  // Turns near the end share the bottom, so the one picked is kept until the thread scrolls.
  const picked = useRef<number | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: new messages move the turns.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const follow = () => {
      if (picked.current !== null && Math.abs(el.scrollTop - picked.current) < 2) return;
      picked.current = null;
      setPosition(positionAt(startsIn(el), el.scrollTop));
    };
    follow();
    el.addEventListener("scroll", follow, { passive: true });
    return () => el.removeEventListener("scroll", follow);
  }, [scroller, turns]);

  const turnTo = useCallback(
    (to: number) => {
      const el = scroller.current;
      if (!el) return;
      el.scrollTop = scrollFor(startsIn(el), to);
      picked.current = el.scrollTop;
      setPosition(to);
    },
    [scroller],
  );

  return { position, turnTo };
}
