import { execFile } from "node:child_process";
import { realpath, stat } from "node:fs/promises";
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

export function expandPath(path: string, home: string = homedir()): string {
  const trimmed = path.trim();
  if (trimmed === "~") return home;
  if (trimmed.startsWith("~/")) return resolve(home, trimmed.slice(2));
  return resolve(trimmed);
}

/** Home, or a folder that holds it: far too much to hand to an agent. */
const isTooBroad = (path: string, home: string) =>
  path === home || home.startsWith(path.endsWith("/") ? path : `${path}/`);

/** The repo a folder is in, or the folder itself when it isn't in one. */
export async function inspectFolder(path: string, home: string = homedir()): Promise<RepoInfo> {
  const abs = expandPath(path, home);
  const info = await stat(abs).catch(() => undefined);
  if (!info?.isDirectory()) throw rpcError("bad_request", `There’s no folder at ${abs}.`);
  const top = await git(abs, ["rev-parse", "--show-toplevel"]);
  const folder = top || (await realpath(abs));
  if (isTooBroad(folder, await realpath(home).catch(() => home))) {
    throw rpcError("bad_request", `${folder} is too broad. Pick a folder inside it.`);
  }
  const branch = top ? await git(top, ["symbolic-ref", "--short", "-q", "HEAD"]) : undefined;
  return { path: folder, name: basename(folder), branch: branch || null, git: Boolean(top) };
}

export async function describeRepo(path: string): Promise<RepoInfo> {
  try {
    return await inspectFolder(path);
  } catch {
    return { path, name: basename(path), branch: null, git: false };
  }
}

export async function initRepo(path: string): Promise<void> {
  const { git: ready } = await inspectFolder(path);
  if (ready) return;
  await run("git", ["init", "-q"], { cwd: path });
}
