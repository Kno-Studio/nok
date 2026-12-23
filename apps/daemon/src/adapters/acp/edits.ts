import { lstat, realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";

/** Follows links, also for a file that doesn't exist yet. Undefined for a link to nowhere. */
async function realPath(path: string): Promise<string | undefined> {
  try {
    return await realpath(path);
  } catch {
    if (await lstat(path).catch(() => undefined)) return undefined;
    const parent = dirname(path);
    if (parent === path) return path;
    const real = await realPath(parent);
    return real && join(real, basename(path));
  }
}

/**
 * Is every edit in one of the repos? Hidden files and folders don't count: they hold git hooks,
 * agent settings and secrets, so those edits are still asked about.
 */
export async function editsStayInRepos(
  paths: string[],
  repos: { path: string }[],
): Promise<boolean> {
  if (paths.length === 0 || !paths.every(isAbsolute)) return false;
  const roots = await Promise.all(repos.map((r) => realPath(r.path)));
  const real = await Promise.all(paths.map(realPath));
  return real.every((path) =>
    roots.some((root) => {
      if (!path || !root) return false;
      const parts = relative(root, path).split(sep);
      return parts[0] !== "" && !parts.some((part) => part.startsWith("."));
    }),
  );
}
