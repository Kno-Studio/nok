import type { ThreadsState } from "@nok/client-runtime";
import { toast } from "@nok/ui/components/sonner";
import { useEffect, useRef } from "react";
import { getSession, useNok } from "@/state/session";
import { ui } from "@/state/ui";

const open = (threadId: string) => () => {
  ui.set({ view: "thread" });
  getSession().openThread(threadId);
};

/**
 * In-app notices for threads you aren't looking at: one needs approval, finished or failed.
 * Only changes after the first snapshot count, so a reload doesn't replay old news.
 */
export function useThreadToasts() {
  const threads = useNok((s) => s.threads);
  const active = useNok((s) => s.activeThreadId);
  const seen = useRef<ThreadsState | null>(null);

  useEffect(() => {
    const before = seen.current;
    seen.current = threads;
    if (!before || before.seq === 0) return;
    for (const id of threads.order) {
      const now = threads.byId[id];
      const was = before.byId[id];
      if (!now || !was || id === active || now.status === was.status) continue;
      const action = { label: "Open", onClick: open(id) };
      if (now.status === "waiting") toast(`${now.title} needs approval`, { action });
      else if (now.status === "failed") toast(`${now.title} failed`, { action });
      else if (now.status === "idle" && was.status === "running") {
        toast(`${now.title} finished`, { action });
      }
    }
  }, [threads, active]);
}
