import type { ThreadState } from "@nok/client-runtime";
import { SidebarMeta, SidebarRow } from "@nok/ui/components/sidebar-row";
import { StatusMark } from "@nok/ui/components/status-mark";
import { ChevronRight } from "lucide-react";
import { useElapsed } from "@/hooks/useElapsed";
import { markFor } from "@/lib/thread-mark";
import { getSession } from "@/state/session";
import { toolIcons } from "./toolIcons";

function SubthreadRow({ thread }: { thread: ThreadState }) {
  const elapsed = useElapsed(thread.status === "running" ? thread.turnStartedAt : null);
  const mark = markFor(thread);
  const Agent = toolIcons.agent;
  const state = {
    running: elapsed,
    waiting: "approve",
    paused: "paused",
    failed: "failed",
    idle: "done",
  }[thread.status];
  return (
    <SidebarRow
      icon={mark ? <StatusMark kind={mark} /> : <Agent strokeWidth={1.75} />}
      label={thread.title}
      onClick={() => getSession().openThread(thread.id)}
      trailing={
        <>
          <SidebarMeta className={thread.status === "waiting" ? "text-ink" : undefined}>
            {state}
          </SidebarMeta>
          <ChevronRight aria-hidden="true" className="size-4 text-fg-3" strokeWidth={1.75} />
        </>
      }
    />
  );
}

/** The threads a turn's agent started; each opens on click. */
export function SubthreadRows({ threads }: { threads: ThreadState[] }) {
  return (
    <section aria-label="Sub-threads" className="flex flex-col gap-px">
      {threads.map((thread) => (
        <SubthreadRow key={thread.id} thread={thread} />
      ))}
    </section>
  );
}
