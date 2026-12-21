import { changeCount, type ThreadState } from "@nok/client-runtime";
import { useEffect, useRef } from "react";
import { ui } from "@/state/ui";

/**
 * Opens the workbench once per thread, when a turn you're watching first changes files. Opening
 * a thread that already has changes leaves the panes alone.
 */
export function useRevealChanges(thread: ThreadState | undefined) {
  const watched = useRef(new Set<string>());
  const revealed = useRef(new Set<string>());
  const count = thread ? changeCount(thread) : 0;
  const id = thread?.id;
  const running = thread?.status === "running";
  useEffect(() => {
    if (!id) return;
    if (count === 0) {
      if (running) watched.current.add(id);
      return;
    }
    if (!watched.current.has(id) || revealed.current.has(id)) return;
    revealed.current.add(id);
    if (!ui.get().workbenchOpen) ui.set({ workbenchOpen: true, workbenchTab: "changes" });
  }, [id, count, running]);
}
