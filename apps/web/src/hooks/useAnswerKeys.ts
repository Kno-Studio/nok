import { useEffect, useRef } from "react";

/** ⌘↵ and ⌘⌫ answer the card that's been waiting longest: the first listener takes the key. */
export function useAnswerKeys(waiting: boolean, on: { onYes: () => void; onNo?: () => void }) {
  const ref = useRef(on);
  ref.current = on;
  useEffect(() => {
    if (!waiting) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) {
        return;
      }
      const act =
        e.key === "Enter" ? ref.current.onYes : e.key === "Backspace" ? ref.current.onNo : null;
      if (!act) return;
      // ⌘⌫ still edits text where there is text to edit.
      const field = e.target as HTMLInputElement | HTMLTextAreaElement | null;
      if (field && "value" in field && field.value) return;
      e.preventDefault();
      act();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [waiting]);
}
