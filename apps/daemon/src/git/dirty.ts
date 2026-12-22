import { lstat, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import type { LineCount } from "@nok/contracts";
import { parseNumstat } from "./changes.ts";
import { git } from "./exec.ts";

const MAX_TEXT = 200_000;
const MAX_TEXTS = 300;

export interface DirtyFile {
  repoPath: string;
  /** Changes when the file is written. */
  stamp: string;
  /** Null when it's binary, too large, or one of too many to keep. */
  text: string | null;
}

/** Every uncommitted file by absolute path. Text already read for the same stamp is reused. */
export async function dirtyFiles(
  repoPath: string,
  known: Map<string, DirtyFile> = new Map(),
): Promise<Map<string, DirtyFile>> {
  const out = await git(repoPath, ["status", "--porcelain", "-z", "--no-renames", "-uall"]);
  const entries = out.split("\0").filter(Boolean);
  const files = await Promise.all(
    entries.map(async (entry, i): Promise<[string, DirtyFile]> => {
      const path = join(repoPath, entry.slice(3));
      const info = await lstat(path).catch(() => null);
      if (!info) return [path, { repoPath, stamp: "gone", text: "" }];
      const stamp = `${info.mtimeMs}:${info.size}`;
      const before = known.get(path);
      if (before?.stamp === stamp) return [path, before];
      const readable = info.isFile() && info.size <= MAX_TEXT && i < MAX_TEXTS;
      const text = readable ? await readFile(path, "utf8").catch(() => null) : null;
      return [path, { repoPath, stamp, text: plain(text) }];
    }),
  );
  return new Map(files);
}

const plain = (text: string | null) => (text === null || text.includes("\0") ? null : text);

/** The committed text of a file that had no changes; empty when it's new. */
export async function committedText(repoPath: string, path: string): Promise<string | null> {
  const spec = `HEAD:./${relative(repoPath, path)}`;
  const text = await git(repoPath, ["show", spec]).catch(() => "");
  return text.length > MAX_TEXT ? null : plain(text);
}

/** Lines added and removed in each pair of texts, in order. */
export async function countLines(pairs: { before: string; after: string }[]): Promise<LineCount[]> {
  if (pairs.length === 0) return [];
  const dir = await mkdtemp(join(tmpdir(), "nok-diff-"));
  try {
    await Promise.all([mkdir(join(dir, "a")), mkdir(join(dir, "b"))]);
    await Promise.all(
      pairs.flatMap(({ before, after }, i) => [
        writeFile(join(dir, "a", `${i}`), before),
        writeFile(join(dir, "b", `${i}`), after),
      ]),
    );
    const args = ["diff", "--no-index", "--no-ext-diff", "--no-renames", "--numstat", "-z"];
    const counts = parseNumstat(await git(dir, [...args, "a", "b"], { okCodes: [0, 1] }));
    return pairs.map((_, i) => {
      const [additions, deletions] = counts.get(`b/${i}`) ?? [0, 0];
      return { additions: additions ?? 0, deletions: deletions ?? 0 };
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
