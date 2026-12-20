import type { ThreadsState } from "@nok/client-runtime";
import { toast } from "@nok/ui/components/sonner";
import { useEffect, useRef } from "react";
import { changeText, threadChanges } from "@/lib/thread-changes";
import { getSession, useNok } from "@/state/session";
import { ui } from "@/state/ui";

export function openThread(threadId: string) {
  ui.set({ view: "thread" });
  getSession().openThread(threadId);
}

/** In-app notices for threads you aren't looking at: one needs approval, finished or failed. */
export function useThreadToasts() {
  const threads = useNok((s) => s.threads);
  const active = useNok((s) => s.activeThreadId);
  const seen = useRef<ThreadsState | null>(null);

  useEffect(() => {
    const before = seen.current;
    seen.current = threads;
    for (const change of threadChanges(before, threads)) {
      if (change.threadId === active) continue;
      toast(changeText(change), {
        action: { label: "Open", onClick: () => openThread(change.threadId) },
      });
    }
  }, [threads, active]);
}
