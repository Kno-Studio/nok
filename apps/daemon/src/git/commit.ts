import { git } from "./exec.ts";

async function shortHead(cwd: string): Promise<string> {
  return (await git(cwd, ["rev-parse", "--short", "HEAD"])).trim();
}

/** Commits every change in the checkout. Returns the short sha. Uses the user's git identity. */
export async function commitAll(cwd: string, message: string): Promise<string> {
  await git(cwd, ["add", "-A"]);
  await git(cwd, ["commit", "-q", "-m", message]);
  return shortHead(cwd);
}

/**
 * Commits only `paths` (repo-relative), leaving everything else the user has staged or
 * changed alone. Returns the short sha.
 */
export async function commitPaths(cwd: string, message: string, paths: string[]): Promise<string> {
  await git(cwd, ["add", "-A", "--", ...paths]);
  await git(cwd, ["commit", "-q", "-m", message, "--only", "--", ...paths]);
  return shortHead(cwd);
}

/** Throws away uncommitted changes, keeping the linked node_modules and copied .env files. */
export async function discardChanges(cwd: string): Promise<void> {
  await git(cwd, ["reset", "-q", "--hard", "HEAD"]);
  await git(cwd, ["clean", "-fdq", "-e", "node_modules", "-e", ".env*"]);
}
