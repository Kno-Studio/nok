import { open, readdir, stat } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentSession, RepoInfo } from "@nok/contracts";
import { inspectFolder } from "./git.ts";

const HEAD_BYTES = 64 * 1024;
const CWD = /"cwd":"((?:[^"\\]|\\.)*)"/;

export interface SuggestOptions {
  projectsDir?: string;
  /** Sessions of agents other than Claude, for the folders they ran in. */
  otherSessions?: () => Promise<Pick<AgentSession, "cwd" | "updatedAt">[]>;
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

async function claudeFolders(projectsDir: string, limit: number) {
  const names = await readdir(projectsDir).catch(() => [] as string[]);
  const recent = (await newest(projectsDir, names)).slice(0, limit);
  const folders = await Promise.all(
    recent.map(async ({ name, mtime }) => {
      const dir = join(projectsDir, name);
      const files = await readdir(dir).catch(() => [] as string[]);
      const sessions = await newest(
        dir,
        files.filter((f) => f.endsWith(".jsonl")),
      );
      const cwd = sessions[0] ? await sessionCwd(join(dir, sessions[0].name)) : undefined;
      return cwd ? [{ cwd, at: mtime }] : [];
    }),
  );
  return folders.flat();
}

/** Repos the user's agents worked in lately, newest first. */
export async function suggestRepos({
  projectsDir = join(homedir(), ".claude", "projects"),
  otherSessions = async () => [],
  limit = 12,
  inspect = inspectFolder,
}: SuggestOptions = {}): Promise<RepoInfo[]> {
  const [claude, others] = await Promise.all([
    claudeFolders(projectsDir, limit),
    otherSessions().catch(() => []),
  ]);
  const folders = [...claude, ...others.map((s) => ({ cwd: s.cwd, at: s.updatedAt }))];
  folders.sort((a, b) => b.at - a.at);
  const repos = new Map<string, RepoInfo>();
  for (const cwd of new Set(folders.map((f) => f.cwd))) {
    if (repos.size >= limit) break;
    if (isTemp(cwd)) continue;
    const repo = await inspect(cwd).catch(() => undefined);
    if (repo?.git && !isTemp(repo.path) && !repos.has(repo.path)) repos.set(repo.path, repo);
  }
  return [...repos.values()];
}
