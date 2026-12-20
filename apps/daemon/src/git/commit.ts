import type { GitIdentity } from "@nok/contracts";
import { git } from "./exec.ts";

/** Commits as the profile's identity when it has one, otherwise as the repo's git config. */
const as = (identity?: GitIdentity | null) =>
  identity ? ["-c", `user.name=${identity.name}`, "-c", `user.email=${identity.email}`] : [];

async function shortHead(cwd: string): Promise<string> {
  return (await git(cwd, ["rev-parse", "--short", "HEAD"])).trim();
}

export async function commitAll(
  cwd: string,
  message: string,
  identity?: GitIdentity | null,
): Promise<string> {
  await git(cwd, ["add", "-A"]);
  await git(cwd, [...as(identity), "commit", "-q", "-m", message]);
  return shortHead(cwd);
}

export async function commitPaths(
  cwd: string,
  message: string,
  paths: string[],
  identity?: GitIdentity | null,
): Promise<string> {
  await git(cwd, ["add", "-A", "--", ...paths]);
  await git(cwd, [...as(identity), "commit", "-q", "-m", message, "--only", "--", ...paths]);
  return shortHead(cwd);
}

/** Throws away uncommitted changes, keeping the linked node_modules and copied .env files. */
export async function discardChanges(cwd: string): Promise<void> {
  await git(cwd, ["reset", "-q", "--hard", "HEAD"]);
  await git(cwd, ["clean", "-fdq", "-e", "node_modules", "-e", ".env*"]);
}
