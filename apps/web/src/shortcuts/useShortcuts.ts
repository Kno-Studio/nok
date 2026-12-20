import { desktopBridge } from "@nok/client-runtime";
import { useEffect, useRef } from "react";
import { matches, SHORTCUTS, type ShortcutId } from "./registry";

/**
 * One window listener for the given handlers. A handler returning false lets the key through.
 * Handlers get the key event, or nothing when the desktop menu ran them.
 */
export function useShortcuts(
  handlers: Partial<Record<ShortcutId, (e?: KeyboardEvent) => unknown>>,
) {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      for (const s of SHORTCUTS) {
        const handler = ref.current[s.id];
        if (!handler || !matches(s, e)) continue;
        if (handler(e) === false) return;
        e.preventDefault();
        return;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    // The desktop menu holds the same accelerators, so its clicks arrive here instead.
    const offMenu = desktopBridge()?.onShortcut((id) => ref.current[id]?.());
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      offMenu?.();
    };
  }, []);
}
