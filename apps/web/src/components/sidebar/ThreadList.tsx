import { cn } from "cn";
import { Check, Pause, Pencil, Trash2, Undo2, X } from "lucide-react";
import { useState } from "react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { useElapsed } from "@/hooks/useElapsed";
import type { ThreadState } from "@/lib/thread-store";
import { age } from "@/lib/time";

function ThreadStatusMark({ thread }: { thread: ThreadState }) {
  switch (thread.status) {
    case "running":
      return (
        <span
          role="img"
          aria-label="Running"
          className="size-1.5 animate-nok-pulse rounded-full bg-ink"
        />
      );
    case "waiting":
      return (
        <span
          role="img"
          aria-label="Needs approval"
          className="box-border size-2 rounded-full border-[1.5px] border-ink"
        />
      );
    case "paused":
      return <Pause aria-label="Paused" className="size-3 text-ink" strokeWidth={2} />;
    case "failed":
      return <X aria-label="Failed" className="size-3 text-danger" strokeWidth={2} />;
    default:
      return <Check aria-label="Done" className="size-3 text-fg-subtle" strokeWidth={2} />;
  }
}

export interface ThreadActions {
  onOpen: (threadId: string) => void;
  onRename: (threadId: string, title: string) => void;
  onDiscard: (threadId: string) => void;
  onDelete: (threadId: string) => void;
}

function ThreadRow({
  thread,
  active,
  actions,
}: {
  thread: ThreadState;
  active: boolean;
  actions: ThreadActions;
}) {
  const [renaming, setRenaming] = useState(false);
  const elapsed = useElapsed(thread.status === "running" ? thread.turnStartedAt : null);
  const busy = thread.status === "running" || thread.status === "waiting";
  const meta = {
    running: elapsed,
    waiting: "approve",
    paused: "paused",
    failed: "failed",
    idle: thread.unread ? "done" : thread.statusAt ? age(thread.statusAt) : "",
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
          if (title && title !== thread.title) actions.onRename(thread.id, title);
          setRenaming(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setRenaming(false);
        }}
        className="min-h-7.5 w-full rounded-row bg-hover px-2.5 py-1.5 text-sm text-ink outline-none"
      />
    );
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <button
            type="button"
            onClick={() => actions.onOpen(thread.id)}
            aria-current={active ? "true" : undefined}
            className={cn(
              "flex min-h-7.5 w-full items-center gap-2.5 rounded-row px-2.5 py-1.5 text-left transition-colors duration-150 ease-out hover:bg-hover",
              active && "bg-hover",
            )}
          />
        }
      >
        <span className="flex w-2.5 justify-center">
          <ThreadStatusMark thread={thread} />
        </span>
        <span
          className={cn(
            "flex-1 truncate text-sm",
            active
              ? "font-medium text-ink"
              : thread.unread
                ? "font-semibold text-ink"
                : "text-fg-2",
          )}
        >
          {thread.title}
        </span>
        {meta && (
          <span
            className={cn(
              "font-mono text-kbd",
              thread.status === "failed" && "text-danger",
              (thread.status === "waiting" || thread.status === "paused") && "text-ink",
              (thread.status === "running" || thread.status === "idle") && "text-fg-subtle",
            )}
          >
            {meta}
          </span>
        )}
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onClick={() => setRenaming(true)}>
          <Pencil strokeWidth={1.75} />
          Rename
        </ContextMenuItem>
        {thread.mode === "worktree" && (
          <ContextMenuItem disabled={busy} onClick={() => actions.onDiscard(thread.id)}>
            <Undo2 strokeWidth={1.75} />
            Discard changes
          </ContextMenuItem>
        )}
        <ContextMenuSeparator />
        <ContextMenuItem disabled={busy} onClick={() => actions.onDelete(thread.id)}>
          <Trash2 strokeWidth={1.75} />
          Delete
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function ThreadList({
  threads,
  activeThreadId,
  ...actions
}: { threads: ThreadState[]; activeThreadId: string | null } & ThreadActions) {
  return (
    <nav aria-label="Threads" className="-mx-2.5 mt-1 flex flex-col gap-px">
      {threads.map((thread) => (
        <ThreadRow
          key={thread.id}
          thread={thread}
          active={thread.id === activeThreadId}
          actions={actions}
        />
      ))}
    </nav>
  );
}
