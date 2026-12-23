import type { Area } from "@nok/client-runtime";
import { type RefObject, useEffect, useState } from "react";
import { browserBridge } from "@/state/browser";

/** How long panes and menus may take to come to rest. */
const SETTLE_MS = 400;

const same = (a: Area | null, b: Area | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height);

/** Dialogs, menus, toasts and a pane being dragged: whatever goes over the panes. */
const floating = () =>
  document.querySelector(
    "body > [data-base-ui-portal] > *, body > [data-dock-drag], [data-sonner-toast]",
  ) !== null;

/** Where the page may show: nowhere while something covers it or its pane is sliding. */
function visibleArea(el: HTMLElement): Area | null {
  if (floating()) return null;
  const { x, y, width, height } = el.getBoundingClientRect();
  const pane = el.closest("[data-slot=pane]")?.getBoundingClientRect();
  const fits =
    !pane ||
    (x >= pane.left - 1 &&
      x + width <= pane.right + 1 &&
      y >= pane.top - 1 &&
      y + height <= pane.bottom + 1);
  return fits && width > 0 && height > 0 ? { x, y, width, height } : null;
}

/**
 * Keeps a tab's native page over an element. It draws above everything in the app, so when
 * something has to go over it a picture takes its place; that's what this returns.
 */
export function useNativeView(ref: RefObject<HTMLElement | null>, tab: string, on: boolean) {
  const [still, setStill] = useState<string | null>(null);
  useEffect(() => {
    const el = ref.current;
    const bridge = browserBridge();
    if (!el || !bridge || !on) return;
    let placed: Area | null = null;
    let until = 0;
    let frame = 0;
    let gone = false;

    const place = (area: Area | null) => {
      if (same(area, placed)) return;
      const hiding = placed !== null && area === null;
      placed = area;
      if (!hiding) {
        bridge.place(tab, area);
        return;
      }
      void bridge
        .still(tab)
        .catch(() => null)
        .then((picture) => {
          if (gone || placed) return;
          setStill(picture);
          bridge.place(tab, null);
        });
    };
    const follow = () => {
      place(visibleArea(el));
      frame = performance.now() < until ? requestAnimationFrame(follow) : 0;
    };
    const look = () => {
      until = performance.now() + SETTLE_MS;
      if (!frame) frame = requestAnimationFrame(follow);
    };

    const sizes = new ResizeObserver(look);
    sizes.observe(el);
    const layers = new MutationObserver(look);
    layers.observe(document.body, { childList: true });
    // Resizing a pane before it moves it without resizing it.
    const pane = el.closest("[data-slot=pane]");
    if (pane) layers.observe(pane, { attributeFilter: ["style"] });
    const toasts = document.querySelector("[data-sonner-toaster]")?.parentElement;
    if (toasts) layers.observe(toasts, { childList: true, subtree: true });
    const events = ["transitionrun", "transitionend", "animationend"] as const;
    for (const name of events) document.addEventListener(name, look);
    window.addEventListener("resize", look);
    look();
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      sizes.disconnect();
      layers.disconnect();
      for (const name of events) document.removeEventListener(name, look);
      window.removeEventListener("resize", look);
      bridge.place(tab, null);
    };
  }, [ref, tab, on]);
  return still;
}
