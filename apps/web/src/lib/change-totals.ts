import type { RepoChanges } from "@nok/contracts";

export interface ChangeTotals {
  files: number;
  additions: number;
  deletions: number;
}

/** Binary files have no line counts and only add to the number of files. */
export function changeTotals(repos: RepoChanges[]): ChangeTotals {
  const files = repos.flatMap((r) => r.files);
  return {
    files: files.length,
    additions: files.reduce((n, f) => n + (f.additions ?? 0), 0),
    deletions: files.reduce((n, f) => n + (f.deletions ?? 0), 0),
  };
}
