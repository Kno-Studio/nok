import { execFile } from "node:child_process";
import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, resolve } from "node:path";
import { promisify } from "node:util";
import type { RepoInfo } from "@nok/contracts";
import { rpcError } from "../rpc-error.ts";

const run = promisify(execFile);

async function git(cwd: string, args: string[]): Promise<string | undefined> {
  try {
    const { stdout } = await run("git", args, { cwd, encoding: "utf8" });
    return stdout.trim();
  } catch {
    return undefined;
  }
}

/** `~/x` → home/x, then absolute. */
export function expandPath(path: string, home: string = homedir()): string {
  const trimmed = path.trim();
  if (trimmed === "~") return home;
  if (trimmed.startsWith("~/")) return resolve(home, trimmed.slice(2));
  return resolve(trimmed);
}

/**
 * The git repo at (or containing) `path`: its top folder, name and branch. Throws bad_request
 * with one line of copy when the path isn't a folder or isn't in a git repo.
 */
export async function inspectRepo(path: string): Promise<RepoInfo> {
  const abs = expandPath(path);
  const info = await stat(abs).catch(() => undefined);
  if (!info?.isDirectory()) throw rpcError("bad_request", `There’s no folder at ${abs}.`);
  const top = await git(abs, ["rev-parse", "--show-toplevel"]);
  if (!top) throw rpcError("bad_request", `${abs} isn’t a git repo.`);
  const branch = await git(top, ["symbolic-ref", "--short", "-q", "HEAD"]);
  return { path: top, name: basename(top), branch: branch || null };
}

/** Like inspectRepo, but never throws: a repo that's gone keeps its path and name. */
export async function describeRepo(path: string): Promise<RepoInfo> {
  try {
    return await inspectRepo(path);
  } catch {
    return { path, name: basename(path), branch: null };
  }
}
