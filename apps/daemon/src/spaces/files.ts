import type { RepoFile } from "@nok/contracts";
import { runRg } from "../mcp/rg.ts";

const MAX_FILES = 20_000;

export async function listRepoFiles(
  repos: { name: string; path: string }[],
): Promise<{ files: RepoFile[]; truncated: boolean }> {
  const per = Math.floor(MAX_FILES / Math.max(1, repos.length));
  const results = await Promise.all(
    repos.map(async (repo) => {
      const { lines, truncated, error } = await runRg(["--files", "--hidden", "-g", "!.git"], {
        cwd: repo.path,
        maxLines: per,
      });
      return { files: lines.sort().map((path) => ({ repo: repo.name, path })), truncated, error };
    }),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error && results.every((r) => r.files.length === 0)) throw new Error(failed.error);
  return {
    files: results.flatMap((r) => r.files),
    truncated: results.some((r) => r.truncated),
  };
}
