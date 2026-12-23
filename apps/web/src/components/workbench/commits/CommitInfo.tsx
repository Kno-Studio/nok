import type { CommitDetails, LogCommit } from "@nok/contracts";
import { IconAction } from "@nok/ui/components/icon-action";
import { LineCounts } from "@nok/ui/components/line-counts";
import { SkeletonRows } from "@nok/ui/components/skeleton";
import { Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { copyText } from "@/lib/copy";
import { fullTime } from "@/lib/time";
import { getSession } from "@/state/session";

const MAX_FILES = 100;

/** Who made a commit, the rest of its message, and the files in it. */
export function CommitInfo({
  commit,
  spaceId,
  threadId,
  repo,
}: {
  commit: LogCommit;
  spaceId: string;
  threadId: string | null;
  repo: string;
}) {
  const [details, setDetails] = useState<CommitDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { sha } = commit;
  useEffect(() => {
    let current = true;
    getSession()
      .request("commits.read", { spaceId, threadId, repo, sha })
      .then(
        (d) => current && setDetails(d),
        (e: Error) => current && setError(e.message),
      );
    return () => {
      current = false;
    };
  }, [spaceId, threadId, repo, sha]);

  return (
    <div className="flex flex-col gap-2 text-xs text-fg-3">
      <p className="text-sm text-fg select-text">{commit.subject}</p>
      <div className="flex items-center gap-1.5">
        <span className="truncate">{commit.author}</span>
        <span aria-hidden="true">·</span>
        <span className="shrink-0">{fullTime(commit.at)}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono select-text">{sha.slice(0, 7)}</span>
        <IconAction
          icon={Copy}
          label="Copy commit id"
          onClick={() => void copyText(sha, "Commit id")}
        />
      </div>
      {error && <p>{error}</p>}
      {!details && !error && <SkeletonRows rows={2} />}
      {details?.body && (
        <p className="text-sm whitespace-pre-wrap text-fg-2 select-text">{details.body}</p>
      )}
      {details && (
        <ul aria-label="Files" className="flex flex-col gap-1">
          {details.files.slice(0, MAX_FILES).map((f) => (
            <li key={f.path} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-mono text-fg-2" title={f.path}>
                {f.path}
              </span>
              {f.additions !== null && f.deletions !== null && (
                <LineCounts additions={f.additions} deletions={f.deletions} />
              )}
            </li>
          ))}
          {details.files.length > MAX_FILES && <li>and {details.files.length - MAX_FILES} more</li>}
        </ul>
      )}
    </div>
  );
}
