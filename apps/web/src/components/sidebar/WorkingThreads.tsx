import { SidebarGroup } from "@nok/ui/components/sidebar-group";
import { SidebarMeta, SidebarRow } from "@nok/ui/components/sidebar-row";
import { StatusMark } from "@nok/ui/components/status-mark";
import { useMemo, useState } from "react";
import { useElapsed } from "@/hooks/useElapsed";
import { markFor } from "@/lib/thread-mark";
import { type WorkingThread, workingThreads } from "@/lib/working-threads";
import { getSession, useNok } from "@/state/session";
import { showThread } from "@/state/ui";

const SHOWN = 4;

function WorkingRow({ thread, space, active }: WorkingThread & { active: boolean }) {
  const waiting = thread.status === "waiting";
  const elapsed = useElapsed(waiting ? null : thread.turnStartedAt);
  const mark = markFor(thread);
  return (
    <SidebarRow
      icon={mark && <StatusMark kind={mark} />}
      label={thread.title}
      title={`${thread.title} · ${space.name}`}
      active={active}
      className="shrink-0"
      onClick={() => {
        showThread();
        getSession().openThread(thread.id);
      }}
      trailing={
        <SidebarMeta className={waiting ? "text-ink" : undefined}>
          {waiting ? "approve" : elapsed}
        </SidebarMeta>
      }
    />
  );
}

/** Every busy thread, whichever profile's page is showing. Gone when nothing runs. */
export function WorkingThreads() {
  const threads = useNok((s) => s.threads);
  const spaces = useNok((s) => s.spaces);
  const activeThreadId = useNok((s) => s.activeThreadId);
  const [showAll, setShowAll] = useState(false);
  const working = useMemo(() => workingThreads(threads, spaces), [threads, spaces]);
  if (working.length === 0) return null;

  const shown = showAll ? working : working.slice(0, SHOWN);
  return (
    <div className="shrink-0 px-2 pt-2">
      <h2 className="pb-1 pl-3 text-xs text-fg-3">Working</h2>
      <SidebarGroup aria-label="Working threads" className="max-h-48 overflow-y-auto">
        {shown.map(({ thread, space }) => (
          <WorkingRow
            key={thread.id}
            thread={thread}
            space={space}
            active={thread.id === activeThreadId}
          />
        ))}
        {working.length > SHOWN && (
          <button
            type="button"
            onClick={() => setShowAll(!showAll)}
            className="h-row shrink-0 rounded-row pl-8 text-left text-xs text-fg-3 hover:bg-hover hover:text-fg"
          >
            {showAll ? "Show fewer" : `${working.length - SHOWN} more`}
          </button>
        )}
      </SidebarGroup>
    </div>
  );
}
