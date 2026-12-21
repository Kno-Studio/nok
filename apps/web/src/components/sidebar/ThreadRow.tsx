import type { ThreadState } from "@nok/client-runtime";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@nok/ui/components/context-menu";
import { SidebarMeta, SidebarRow } from "@nok/ui/components/sidebar-row";
import { StatusMark } from "@nok/ui/components/status-mark";
import { cn } from "cn";
import { Pencil, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { useElapsed } from "@/hooks/useElapsed";
import { markFor } from "@/lib/thread-mark";
import { age } from "@/lib/time";
import { getSession } from "@/state/session";
import { confirmThen, DELETE_COPY, DISCARD_COPY, showThread } from "@/state/ui";

export function ThreadRow({ thread, active }: { thread: ThreadState; active: boolean }) {
  const [renaming, setRenaming] = useState(false);
  const elapsed = useElapsed(thread.status === "running" ? thread.turnStartedAt : null);
  const busy = thread.status === "running" || thread.status === "waiting";
  const session = getSession();
  const mark = markFor(thread);
  const meta = {
    running: elapsed,
    waiting: "approve",
    paused: "paused",
    failed: "failed",
    idle: thread.statusAt ? age(thread.statusAt) : "",
  }[thread.status];

  if (renaming) {
    return (
      <input
        aria-label="Thread name"
        defaultValue={thread.title}
        // biome-ignore lint/a11y/noAutofocus: the user just chose Rename.
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        onBlur={(e) => {
          const title = e.currentTarget.value.trim();
          if (title && title !== thread.title) {
            session.run(session.request("thread.rename", { threadId: thread.id, title }));
          }
          setRenaming(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setRenaming(false);
        }}
        className="h-row w-full rounded-row bg-selected pr-2 pl-8 text-sm text-fg outline-none"
      />
    );
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <SidebarRow
            icon={mark ? <StatusMark kind={mark} /> : <span />}
            label={thread.title}
            active={active}
            strong={thread.unread && !active}
            onClick={() => {
              showThread();
              session.openThread(thread.id);
            }}
            trailing={
              meta ? (
                <SidebarMeta
                  className={cn(
                    thread.status === "failed" && "text-danger",
                    (thread.status === "waiting" || thread.status === "paused") && "text-ink",
                  )}
                >
                  {meta}
                </SidebarMeta>
              ) : undefined
            }
          />
        }
      />
      <ContextMenuContent>
        <ContextMenuItem onClick={() => setRenaming(true)}>
          <Pencil strokeWidth={1.75} />
          Rename
        </ContextMenuItem>
        {thread.mode === "worktree" && (
          <ContextMenuItem
            disabled={busy}
            onClick={() =>
              confirmThen(DISCARD_COPY, () =>
                session.run(session.request("thread.discard", { threadId: thread.id })),
              )
            }
          >
            <Undo2 strokeWidth={1.75} />
            Discard changes
          </ContextMenuItem>
        )}
        <ContextMenuSeparator />
        <ContextMenuItem
          disabled={busy}
          onClick={() =>
            confirmThen(DELETE_COPY, () =>
              session.run(session.request("thread.delete", { threadId: thread.id })),
            )
          }
        >
          <Trash2 strokeWidth={1.75} />
          Delete
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
