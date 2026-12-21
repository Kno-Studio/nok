import { changeCount, type ThreadState } from "@nok/client-runtime";
import { EmptyState } from "@nok/ui/components/empty-state";
import { ChangeList } from "./ChangeList";
import { CommitBar } from "./CommitBar";

/** What the open thread changed, and the commit. */
export function Changes({ thread }: { thread?: ThreadState }) {
  const count = thread ? changeCount(thread) : 0;
  const committable =
    thread?.changes?.reduce((n, r) => n + r.files.filter((f) => f.byThread).length, 0) ?? 0;
  const others = count - committable;
  const branches = [...new Set(thread?.repos.map((r) => r.branch ?? "detached HEAD"))];
  return (
    <>
      <div className="min-h-0 flex-1">
        {thread?.changes && count > 0 ? (
          <ChangeList key={thread.id} repos={thread.changes} mode={thread.mode} />
        ) : (
          <EmptyState title="No changes">
            {thread
              ? "Edits this thread makes show up here."
              : "Changes show up here once a thread edits files."}
          </EmptyState>
        )}
      </div>
      {thread && thread.repos.length > 0 && (
        <>
          {thread.mode === "local" && others > 0 && (
            <p className="px-4 pt-2 text-sm text-fg-3">
              Files marked yours weren’t edited by this thread and stay out of the commit.
            </p>
          )}
          <CommitBar
            mode={thread.mode}
            branch={branches.length > 1 ? `${branches.length} branches` : (branches[0] ?? null)}
            committable={committable}
            busy={thread.status === "running" || thread.status === "waiting"}
            defaultMessage={thread.title}
          />
        </>
      )}
    </>
  );
}
