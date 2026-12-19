import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { basename, resolve } from "node:path";

function gitTopLevel(cwd: string): string | undefined {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8" }).trim();
  } catch {
    return undefined;
  }
}

/**
 * The one repo threads run in until workspaces exist: $NOK_REPO, else the git repo the
 * daemon was started in, else its working folder.
 */
export function resolveRepo(
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd(),
): { path: string; name: string } {
  const path = resolve(env.NOK_REPO ?? gitTopLevel(cwd) ?? cwd);
  if (!statSync(path, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`NOK_REPO is not a folder: ${path}`);
  }
  return { path, name: basename(path) };
}
