import type { ThreadState } from "@nok/client-runtime";
import type { LogCommit, Space } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { CommitPanel, LANE_COLORS } from "@nok/ui/components/commit-row";
import { EmptyState } from "@nok/ui/components/empty-state";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { Toggle } from "@nok/ui/components/toggle";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { layoutGraph } from "@/lib/commit-graph";
import { readJson, writeJson } from "@/lib/store";
import { getSession, useNok } from "@/state/session";
import { Choice } from "../Choice";
import { RefreshButton } from "../RefreshButton";
import { CommitInfo } from "./CommitInfo";
import { CommitItem } from "./CommitItem";

const KEY = "nok.allBranches";
const PAGE = 200;

/** A repo's history as a graph: the branch and where it's pushed to, or every branch. */
export function CommitsPane({ space, thread }: { space: Space; thread?: ThreadState }) {
  const connected = useNok((s) => s.status === "connected");
  const repos = space.repos.filter((r) => r.git);
  const [chosen, setChosen] = useState<string | null>(null);
  const [all, setAll] = useState(() => readJson(KEY, false));
  const [limit, setLimit] = useState(PAGE);
  const [log, setLog] = useState<{ commits: LogCommit[]; more: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [asked, setAsked] = useState(0);
  const [open, setOpen] = useState<string | null>(null);

  const repo = (repos.find((r) => r.name === chosen) ?? repos[0])?.name;
  const spaceId = space.id;
  const threadId = thread?.id ?? null;
  // An agent may have committed when its turn starts or ends.
  const turn = thread?.statusAt;

  useEffect(() => {
    if (!connected || !repo) return;
    void asked;
    void turn;
    let current = true;
    setLoading(true);
    getSession()
      .request("commits.list", { spaceId, threadId, repo, all, limit })
      .then(
        (next) => {
          if (!current) return;
          setLog(next);
          setError(null);
        },
        (e: Error) => current && setError(e.message),
      )
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [connected, spaceId, threadId, repo, all, limit, asked, turn]);

  useEffect(() => {
    const onFocus = () => setAsked((n) => n + 1);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  const rows = useMemo(() => layoutGraph(log?.commits ?? [], LANE_COLORS), [log]);
  const toggle = useCallback((sha: string) => setOpen((was) => (was === sha ? null : sha)), []);

  if (!repo)
    return <EmptyState title="No git repo">Commits show up here once there is one.</EmptyState>;
  return (
    <>
      <div className="flex shrink-0 items-center gap-1 px-3 pb-2">
        {repos.length > 1 && (
          <Choice
            label="Repo"
            options={repos.map((r) => ({ id: r.name, label: r.name }))}
            value={repo}
            onChange={(next) => {
              setChosen(next);
              setLog(null);
              setLimit(PAGE);
            }}
          />
        )}
        <Toggle
          pressed={all}
          onPressedChange={(pressed) => {
            setAll(pressed);
            writeJson(KEY, pressed);
          }}
        >
          All branches
        </Toggle>
        <span className="flex-1" />
        <RefreshButton loading={loading} onClick={() => setAsked((n) => n + 1)} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-3">
        {error ? (
          <EmptyState title="Couldn’t read the history">{error}</EmptyState>
        ) : !log ? (
          <Loading label="Loading commits" className="px-1">
            <SkeletonRows rows={12} icon meta />
          </Loading>
        ) : rows.length === 0 ? (
          <EmptyState doodle="sprout" title="No commits yet" />
        ) : (
          rows.map((row) => (
            <Fragment key={row.commit.sha}>
              <CommitItem row={row} open={open === row.commit.sha} onToggle={toggle} />
              {open === row.commit.sha && (
                <CommitPanel below={row.below} lanes={row.lanes}>
                  <CommitInfo
                    commit={row.commit}
                    spaceId={spaceId}
                    threadId={threadId}
                    repo={repo}
                  />
                </CommitPanel>
              )}
            </Fragment>
          ))
        )}
        {log?.more && !error && (
          <Button
            variant="quiet"
            className="mt-2 self-center"
            disabled={loading}
            onClick={() => setLimit((n) => n + PAGE)}
          >
            Show more
          </Button>
        )}
      </div>
    </>
  );
}
