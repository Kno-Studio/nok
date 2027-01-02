import { changeCount, type ThreadState } from "@nok/client-runtime";
import type { ThreadRepo } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { EmptyState } from "@nok/ui/components/empty-state";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { getSession, useNok } from "@/state/session";
import { ChangeList } from "./ChangeList";
import { CommitBar } from "./CommitBar";

function NoGit({ thread, path }: { thread: ThreadState; path: string }) {
  const session = getSession();
  const setUp = () =>
    session.run(session.request("repo.init", { path }).then(() => session.openThread(thread.id)));
  return (
    <EmptyState title="No git in this folder" action={<Button onClick={setUp}>Set up git</Button>}>
      Changes and commits need it.
    </EmptyState>
  );
}

/** What the open thread changed, and the commit. */
export function Changes({ thread }: { thread?: ThreadState }) {
  const count = thread ? changeCount(thread) : 0;
  const committable =
    thread?.changes?.reduce((n, r) => n + r.files.filter((f) => f.byThread).length, 0) ?? 0;
  const busy = thread?.status === "running" || thread?.status === "waiting";
  const others = count - committable;
  const space = useNok((s) => s.spaces?.find((x) => x.id === thread?.spaceId));
  // A thread learns its branch when a turn starts; git may have been set up since.
  const branchOf = (r: ThreadRepo) =>
    r.branch ?? space?.repos.find((s) => s.path === r.repoPath)?.branch ?? "detached HEAD";
  const branches = [...new Set(thread?.repos.map(branchOf))];
  const plain = space?.repos.every((r) => !r.git) ? space.repos[0] : undefined;
  if (thread && plain) return <NoGit thread={thread} path={plain.path} />;
  return (
    <>
      <div className="min-h-0 flex-1">
        {thread?.changes === null && !busy && thread.repos.length > 0 ? (
          <Loading label="Loading changes" className="px-2 pt-1">
            <SkeletonRows rows={5} icon meta />
          </Loading>
        ) : thread?.changes && count > 0 ? (
          <ChangeList key={thread.id} repos={thread.changes} mode={thread.mode} />
        ) : (
          <EmptyState doodle="cat" title="No changes">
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
            busy={busy}
            defaultMessage={thread.title}
          />
        </>
      )}
    </>
  );
}
