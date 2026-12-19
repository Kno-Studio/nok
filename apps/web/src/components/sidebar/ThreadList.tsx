import { cn } from "cn";
import { Check, X } from "lucide-react";
import { useElapsed } from "@/hooks/useElapsed";
import type { ThreadState } from "@/lib/thread-store";

function ThreadStatusMark({ thread }: { thread: ThreadState }) {
  if (thread.status === "running") {
    return (
      <span
        role="img"
        aria-label="Running"
        className="size-1.5 animate-nok-pulse rounded-full bg-ink"
      />
    );
  }
  if (thread.status === "waiting") {
    return (
      <span
        role="img"
        aria-label="Needs approval"
        className="box-border size-2 rounded-full border-[1.5px] border-ink"
      />
    );
  }
  if (thread.status === "failed") {
    return <X aria-label="Failed" className="size-3 text-danger" strokeWidth={2} />;
  }
  return <Check aria-label="Done" className="size-3 text-fg-subtle" strokeWidth={2} />;
}

function ThreadRow({
  thread,
  active,
  onOpen,
}: {
  thread: ThreadState;
  active: boolean;
  onOpen: () => void;
}) {
  const elapsed = useElapsed(thread.status === "running" ? thread.turnStartedAt : null);
  const meta = {
    running: elapsed,
    waiting: "approve",
    failed: "failed",
    idle: thread.unread ? "done" : "",
  }[thread.status];
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex min-h-7.5 w-full items-center gap-2.5 rounded-row px-2.5 py-1.5 text-left transition-colors duration-150 ease-out hover:bg-hover",
        active && "bg-hover",
      )}
    >
      <span className="flex w-2.5 justify-center">
        <ThreadStatusMark thread={thread} />
      </span>
      <span
        className={cn(
          "flex-1 truncate text-sm",
          active ? "font-medium text-ink" : thread.unread ? "font-semibold text-ink" : "text-fg-2",
        )}
      >
        {thread.title}
      </span>
      {meta && (
        <span
          className={cn(
            "font-mono text-kbd",
            thread.status === "failed" && "text-danger",
            thread.status === "waiting" && "text-ink",
            (thread.status === "running" || thread.status === "idle") && "text-fg-subtle",
          )}
        >
          {meta}
        </span>
      )}
    </button>
  );
}

/** The space's threads, newest first, each with its state: running, done, failed. */
export function ThreadList({
  threads,
  activeThreadId,
  onOpen,
}: {
  threads: ThreadState[];
  activeThreadId: string | null;
  onOpen: (threadId: string) => void;
}) {
  return (
    <nav aria-label="Threads" className="-mx-2.5 mt-1 flex flex-col gap-px">
      {threads.map((thread) => (
        <ThreadRow
          key={thread.id}
          thread={thread}
          active={thread.id === activeThreadId}
          onOpen={() => onOpen(thread.id)}
        />
      ))}
    </nav>
  );
}
