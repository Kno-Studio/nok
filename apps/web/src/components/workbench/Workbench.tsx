import type { ThreadState } from "@/lib/thread-store";
import { changeCount } from "@/lib/thread-store";
import { ChangeList } from "./ChangeList";
import { CommitBar } from "./CommitBar";

interface WorkbenchProps {
  thread?: ThreadState;
  onCommit: (message: string) => Promise<unknown>;
  onDiscard: () => void;
}

/** Right pane, flat like the sidebar. Opens on a thread's first change, or with ⌘J. */
export function Workbench({ thread, onCommit, onDiscard }: WorkbenchProps) {
  const count = thread ? changeCount(thread) : 0;
  const committable =
    thread?.changes?.reduce((n, r) => n + r.files.filter((f) => f.byThread).length, 0) ?? 0;
  const others = count - committable;
  const branches = [...new Set(thread?.repos.map((r) => r.branch ?? "detached HEAD"))];
  return (
    <section aria-label="Workbench" className="flex h-full min-w-0 flex-col">
      <div role="tablist" className="flex h-13 shrink-0 items-center gap-0.5 px-3">
        <button
          type="button"
          role="tab"
          aria-selected="true"
          className="inline-flex min-h-7.5 items-center gap-1.5 rounded-row bg-hover px-2.5 text-note font-semibold"
        >
          Changes
          {count > 0 && <span className="font-mono text-xs text-fg-muted">{count}</span>}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {thread?.changes && count > 0 ? (
          <ChangeList repos={thread.changes} mode={thread.mode} />
        ) : (
          <div className="flex h-full items-center justify-center px-6 text-center text-note text-fg-muted">
            {thread
              ? "No uncommitted changes. Edits this thread makes show up here."
              : "Changes show up here once a thread edits files."}
          </div>
        )}
      </div>
      {thread && thread.repos.length > 0 && (
        <>
          {thread.mode === "local" && others > 0 && (
            <p className="px-5 pt-2 text-note text-fg-muted">
              Files marked yours weren’t edited by this thread and stay out of the commit.
            </p>
          )}
          <CommitBar
            mode={thread.mode}
            branch={branches.length > 1 ? `${branches.length} branches` : (branches[0] ?? null)}
            committable={committable}
            busy={thread.status === "running" || thread.status === "waiting"}
            defaultMessage={thread.title}
            onCommit={onCommit}
            onDiscard={onDiscard}
          />
        </>
      )}
    </section>
  );
}
