import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type { ChangedFile, FileStatus } from "@nok/contracts";
import { git } from "./exec.ts";

/** Git's empty tree, to diff against in a repo with no commits yet. */
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
const MAX_FILES = 300;
const MAX_PATCH = 200_000;

const STATUS: Record<string, FileStatus> = {
  A: "added",
  M: "modified",
  D: "deleted",
  R: "renamed",
};

async function base(cwd: string): Promise<string> {
  const head = await git(cwd, ["rev-parse", "-q", "--verify", "HEAD"]).catch(() => "");
  return head.trim() ? "HEAD" : EMPTY_TREE;
}

/** `git diff --name-status -z` → path → status (renames keyed by their new path). */
function parseNameStatus(out: string): Map<string, FileStatus> {
  const parts = out.split("\0");
  const map = new Map<string, FileStatus>();
  for (let i = 0; i < parts.length - 1; ) {
    const code = parts[i]?.[0] ?? "";
    if (code === "R" || code === "C") {
      map.set(parts[i + 2] as string, "renamed");
      i += 3;
    } else {
      map.set(parts[i + 1] as string, STATUS[code] ?? "modified");
      i += 2;
    }
  }
  return map;
}

/** `git diff --numstat -z` → path → [additions, deletions], null counts for binary files. */
function parseNumstat(out: string): Map<string, [number | null, number | null]> {
  const parts = out.split("\0");
  const map = new Map<string, [number | null, number | null]>();
  for (let i = 0; i < parts.length - 1; ) {
    const [add, del, path] = (parts[i] as string).split("\t");
    const count = (n?: string) => (n === "-" || n === undefined ? null : Number(n));
    if (path === "") {
      map.set(parts[i + 2] as string, [count(add), count(del)]);
      i += 3;
    } else {
      map.set(path as string, [count(add), count(del)]);
      i += 1;
    }
  }
  return map;
}

/** Splits a multi-file unified diff into one patch per (new) path. */
function splitPatch(out: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const chunk of out.split(/^(?=diff --git )/m)) {
    if (!chunk.startsWith("diff --git ")) continue;
    const path =
      chunk.match(/^rename to (.+)$/m)?.[1] ??
      chunk.match(/^\+\+\+ b\/(.+)$/m)?.[1] ??
      chunk.match(/^--- a\/(.+)$/m)?.[1];
    if (path) map.set(path, chunk);
  }
  return map;
}

/** A new, untracked file as a diff against nothing. */
async function untrackedFile(cwd: string, path: string): Promise<Omit<ChangedFile, "byThread">> {
  const full = join(cwd, path);
  const info = await stat(full);
  const buf = info.size > MAX_PATCH ? null : await readFile(full);
  if (!buf || buf.includes(0)) {
    return { path, status: "added", additions: null, deletions: null, patch: "" };
  }
  const text = buf.toString("utf8");
  const lines = text === "" ? [] : text.replace(/\n$/, "").split("\n");
  const patch = [
    `diff --git a/${path} b/${path}`,
    "new file mode 100644",
    "--- /dev/null",
    `+++ b/${path}`,
    `@@ -0,0 +1,${lines.length} @@`,
    ...lines.map((l) => `+${l}`),
    "",
  ].join("\n");
  return { path, status: "added", additions: lines.length, deletions: 0, patch };
}

/**
 * The uncommitted changes in a checkout, against its HEAD, untracked files included.
 * `byThread` says which repo-relative paths the thread edited.
 */
export async function readChanges(
  cwd: string,
  byThread: (path: string) => boolean,
): Promise<ChangedFile[]> {
  const from = await base(cwd);
  const [names, nums, patch, others] = await Promise.all([
    git(cwd, ["diff", from, "-M", "--name-status", "-z"]),
    git(cwd, ["diff", from, "-M", "--numstat", "-z"]),
    git(cwd, ["diff", from, "-M", "--no-color", "--no-ext-diff"]),
    git(cwd, ["ls-files", "--others", "--exclude-standard", "-z"]),
  ]);
  const counts = parseNumstat(nums);
  const patches = splitPatch(patch);
  const files: ChangedFile[] = [];
  for (const [path, status] of parseNameStatus(names)) {
    const [additions, deletions] = counts.get(path) ?? [null, null];
    const text = patches.get(path) ?? "";
    files.push({
      path,
      status,
      additions,
      deletions,
      patch: text.length > MAX_PATCH ? "" : text,
      byThread: byThread(path),
    });
  }
  for (const path of others.split("\0").filter(Boolean)) {
    if (files.length >= MAX_FILES) break;
    files.push({ ...(await untrackedFile(cwd, path)), byThread: byThread(path) });
  }
  return files.slice(0, MAX_FILES).sort((a, b) => a.path.localeCompare(b.path));
}
