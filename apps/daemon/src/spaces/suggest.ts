import { open, readdir, stat } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { RepoInfo } from "@nok/contracts";
import { inspectRepo } from "./git.ts";

const HEAD_BYTES = 64 * 1024;
const CWD = /"cwd":"((?:[^"\\]|\\.)*)"/;

export interface SuggestOptions {
  /** Claude Code's session folders. */
  projectsDir?: string;
  /** How many recent session folders to look at. */
  limit?: number;
  inspect?: (path: string) => Promise<RepoInfo>;
}

async function newest(dir: string, names: string[]) {
  const stamped = await Promise.all(
    names.map(async (name) => ({
      name,
      mtime: (await stat(join(dir, name)).catch(() => null))?.mtimeMs ?? 0,
    })),
  );
  return stamped.sort((a, b) => b.mtime - a.mtime);
}

/** The `cwd` a session ran in, from the start of its log. Reads that one field, never messages. */
async function sessionCwd(file: string): Promise<string | undefined> {
  const handle = await open(file, "r").catch(() => undefined);
  if (!handle) return undefined;
  try {
    const buf = Buffer.alloc(HEAD_BYTES);
    const { bytesRead } = await handle.read(buf, 0, HEAD_BYTES, 0);
    const match = CWD.exec(buf.subarray(0, bytesRead).toString("utf8"));
    return match?.[1] ? (JSON.parse(`"${match[1]}"`) as string) : undefined;
  } catch {
    return undefined;
  } finally {
    await handle.close();
  }
}

const isTemp = (path: string) =>
  [tmpdir(), "/tmp/", "/private/tmp/", "/private/var/folders/", "/var/folders/"].some((p) =>
    path.startsWith(p),
  );

/**
 * Git repos the user worked in recently with Claude Code, most recent first. Looks at the newest
 * session file of each recent project folder; skips temp folders and anything no longer a repo.
 */
export async function suggestRepos({
  projectsDir = join(homedir(), ".claude", "projects"),
  limit = 12,
  inspect = inspectRepo,
}: SuggestOptions = {}): Promise<RepoInfo[]> {
  const folders = await readdir(projectsDir).catch(() => [] as string[]);
  const recent = (await newest(projectsDir, folders)).slice(0, limit);
  const repos: RepoInfo[] = [];
  const seen = new Set<string>();
  for (const { name } of recent) {
    const dir = join(projectsDir, name);
    const files = await readdir(dir).catch(() => [] as string[]);
    const sessions = await newest(
      dir,
      files.filter((f) => f.endsWith(".jsonl")),
    );
    const cwd = sessions[0] ? await sessionCwd(join(dir, sessions[0].name)) : undefined;
    if (!cwd || isTemp(cwd)) continue;
    const repo = await inspect(cwd).catch(() => undefined);
    if (!repo || seen.has(repo.path) || isTemp(repo.path)) continue;
    seen.add(repo.path);
    repos.push(repo);
  }
  return repos;
}
