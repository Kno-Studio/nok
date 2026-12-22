import type { RepoInfo } from "@nok/contracts";
import type { ReactNode } from "react";
import { shortPath } from "@/lib/paths";

export function RepoLine({ repo, action }: { repo: RepoInfo; action?: ReactNode }) {
  return (
    <div className="flex min-h-row min-w-0 items-center gap-2.5 rounded-row px-2 py-1">
      <span className="shrink-0 text-sm font-semibold text-fg">{repo.name}</span>
      <span className="shrink-0 font-mono text-xs text-fg-3">
        {repo.git ? (repo.branch ?? "detached") : "no git"}
      </span>
      <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg-3" title={repo.path}>
        {shortPath(repo.path)}
      </span>
      {action}
    </div>
  );
}
