import type { ThreadState } from "@nok/client-runtime";
import type { Space } from "@nok/contracts";
import { EmptyState } from "@nok/ui/components/empty-state";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { useEffect, useState } from "react";
import { CopyCommand } from "@/components/welcome/CopyCommand";
import { useProfileSpaces } from "@/hooks/useProfileSpaces";
import { filterPulls, threadPulls } from "@/lib/pulls";
import { loadPulls, usePulls } from "@/state/pulls";
import { useNok } from "@/state/session";
import { PullFilters } from "./PullFilters";
import { PullList } from "./PullList";

/** The pull requests of a project, or of all of the profile's, with filters. */
export function PullsPane({ space, thread }: { space?: Space; thread?: ThreadState }) {
  const spaces = useProfileSpaces() ?? [];
  const connected = useNok((s) => s.status === "connected");
  const [search, setSearch] = useState("");
  const { repos, loading, project, state } = usePulls((s) => s);
  const threadOnly = usePulls((s) => s.threadOnly) && thread !== undefined;

  const chosen = spaces.find((s) => s.id === project) ?? space;
  const from = !threadOnly && project === "all" ? spaces : [threadOnly ? space : chosen];
  const ids = from
    .flatMap((s) => (s ? [s.id] : []))
    .sort()
    .join(" ");
  const load = (fresh: boolean) => {
    for (const id of ids.split(" ").filter(Boolean)) void loadPulls(id, fresh);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: `load` only depends on these.
  useEffect(() => {
    if (connected) load(false);
  }, [ids, connected]);

  const lists = ids.split(" ").flatMap((id) => repos[id] ?? []);
  const known = ids.split(" ").some((id) => repos[id]);
  const busy = ids.split(" ").some((id) => loading[id]);
  // Two projects can hold the same repo.
  const all = [...new Map(lists.flatMap((r) => r.pulls).map((p) => [p.url, p])).values()];
  const mine = threadOnly && thread ? threadPulls(thread, all) : all;
  const shown = filterPulls(mine, { state, search });
  const problems = new Map(
    lists.flatMap((r) => (r.problem ? [[r.problem.message, r.problem]] : [])),
  );

  const nothing =
    lists.length === 0
      ? { title: "Not on GitHub", text: "Pull requests show up here for GitHub repos." }
      : mine.length === 0
        ? { title: "No pull requests", text: threadOnly ? "This thread hasn’t opened any." : "" }
        : { title: "No matches", text: "Try another filter." };

  return (
    <>
      <PullFilters
        search={search}
        onSearch={setSearch}
        spaces={spaces}
        current={space}
        inThread={thread !== undefined}
        loading={busy}
        onRefresh={() => load(true)}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pb-3">
        {[...problems.values()].map(({ message, fix }) => (
          <NoticeRow
            key={message}
            className="mx-1"
            actions={
              fix && <CopyCommand title="Set up GitHub" command={fix} onDone={() => load(true)} />
            }
          >
            {message}
          </NoticeRow>
        ))}
        {!known ? (
          <Loading label="Loading pull requests" className="px-1">
            <SkeletonRows rows={8} meta />
          </Loading>
        ) : shown.length > 0 ? (
          <PullList pulls={shown} ages />
        ) : (
          problems.size === 0 && (
            <EmptyState doodle="coffee" title={nothing.title}>
              {nothing.text}
            </EmptyState>
          )
        )}
      </div>
    </>
  );
}
