import type { RepoInfo } from "@nok/contracts";
import type { ReactNode } from "react";
import { shortPath } from "@/lib/paths";

/** One repo as a flat line: name, branch, path, and an optional action on the right. */
export function RepoLine({ repo, action }: { repo: RepoInfo; action?: ReactNode }) {
  return (
    <div className="flex min-h-7.5 min-w-0 items-center gap-2.5 rounded-row px-2 py-1">
      <span className="shrink-0 text-sm font-medium text-fg-strong">{repo.name}</span>
      <span className="shrink-0 font-mono text-meta text-fg-subtle">
        {repo.branch ?? "detached"}
      </span>
      <span
        className="min-w-0 flex-1 truncate font-mono text-meta text-fg-subtle"
        title={repo.path}
      >
        {shortPath(repo.path)}
      </span>
      {action}
    </div>
  );
}
