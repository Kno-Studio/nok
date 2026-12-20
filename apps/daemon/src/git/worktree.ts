import { copyFile, mkdir, readdir, stat, symlink } from "node:fs/promises";
import { dirname, join } from "node:path";
import { git } from "./exec.ts";

/** `nok/<slug>-<suffix>` from the thread's first line, e.g. nok/fix-login-redirect-a1b2. */
export function branchName(title: string, suffix: string): string {
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return `nok/${slug || "thread"}-${suffix}`;
}

const exists = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  );

/**
 * Adds a worktree of `repo` at `dir` on a new `branch` from the repo's HEAD, then makes it
 * usable straight away: links the repo's node_modules and copies its top-level .env files.
 */
export async function addWorktree(repo: string, dir: string, branch: string): Promise<void> {
  const head = await git(repo, ["rev-parse", "-q", "--verify", "HEAD"]).catch(() => "");
  if (!head.trim())
    throw new Error(`${repo} has no commits yet, so a worktree can’t start from it.`);
  await mkdir(dirname(dir), { recursive: true });
  await git(repo, ["worktree", "add", "-q", "-b", branch, dir, "HEAD"]);
  await shareSetup(repo, dir);
}

async function shareSetup(repo: string, dir: string): Promise<void> {
  const modules = join(repo, "node_modules");
  if ((await exists(modules)) && !(await exists(join(dir, "node_modules")))) {
    await symlink(modules, join(dir, "node_modules"), "dir");
  }
  for (const name of await readdir(repo)) {
    if (!name.startsWith(".env")) continue;
    const target = join(dir, name);
    if (!(await exists(target))) await copyFile(join(repo, name), target);
  }
}
