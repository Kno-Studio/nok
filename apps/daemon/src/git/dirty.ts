import { lstat } from "node:fs/promises";
import { join } from "node:path";
import { git } from "./exec.ts";

/** Every uncommitted file by absolute path, with a stamp that changes when it's written. */
export async function dirtyFiles(repoPath: string): Promise<Map<string, string>> {
  const out = await git(repoPath, ["status", "--porcelain", "-z", "--no-renames", "-uall"]);
  const entries = out.split("\0").filter(Boolean);
  const stamped = await Promise.all(
    entries.map(async (entry): Promise<[string, string]> => {
      const path = join(repoPath, entry.slice(3));
      const info = await lstat(path).catch(() => null);
      return [path, info ? `${info.mtimeMs}:${info.size}` : "gone"];
    }),
  );
  return new Map(stamped);
}
