import { open, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import type { AgentSession } from "@nok/contracts";

const HEAD_BYTES = 256 * 1024;
const TITLE_MAX = 80;

export interface HistoryOptions {
  projectsDir?: string;
  limit?: number;
}

const defaultDir = () =>
  join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "projects");

async function sessionFiles(projectsDir: string) {
  const folders = await readdir(projectsDir).catch(() => [] as string[]);
  const files = await Promise.all(
    folders.map(async (folder) => {
      const names = await readdir(join(projectsDir, folder)).catch(() => [] as string[]);
      return names.filter((n) => n.endsWith(".jsonl")).map((n) => join(projectsDir, folder, n));
    }),
  );
  return files.filter((f) => f.length > 0);
}

function promptText(content: unknown): string | undefined {
  const text =
    typeof content === "string"
      ? content
      : Array.isArray(content)
        ? content.find((p) => p?.type === "text")?.text
        : undefined;
  if (typeof text !== "string") return undefined;
  const line = text.trim().split("\n")[0]?.trim();
  if (!line || line.startsWith("<")) return undefined;
  return line.length > TITLE_MAX ? `${line.slice(0, TITLE_MAX - 1)}…` : line;
}

// Reads only the head of a session log: its folder, its title and its first prompt.
async function readSession(file: string, updatedAt: number): Promise<AgentSession | undefined> {
  const handle = await open(file, "r").catch(() => undefined);
  if (!handle) return undefined;
  try {
    const buf = Buffer.alloc(HEAD_BYTES);
    const { bytesRead } = await handle.read(buf, 0, HEAD_BYTES, 0);
    let cwd: string | undefined;
    let title: string | undefined;
    let prompt: string | undefined;
    for (const line of buf.subarray(0, bytesRead).toString("utf8").split("\n")) {
      let entry: Record<string, unknown>;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }
      if (entry.type === "custom-title" && typeof entry.customTitle === "string") {
        title = entry.customTitle;
      }
      if (entry.type !== "user" || entry.isSidechain || entry.isMeta) continue;
      if (!cwd && typeof entry.cwd === "string") cwd = entry.cwd;
      prompt ??= promptText((entry.message as { content?: unknown } | undefined)?.content);
      if (cwd && prompt && title) break;
    }
    if (!cwd || !(title ?? prompt)) return undefined;
    return {
      agent: "claude",
      id: basename(file, ".jsonl"),
      cwd,
      title: (title ?? prompt) as string,
      updatedAt,
    };
  } finally {
    await handle.close();
  }
}

export async function listClaudeSessions({
  projectsDir = defaultDir(),
  limit = 200,
}: HistoryOptions = {}): Promise<AgentSession[]> {
  const files = (await sessionFiles(projectsDir)).flat();
  const stamped = await Promise.all(
    files.map(async (file) => ({
      file,
      mtime: (await stat(file).catch(() => null))?.mtimeMs ?? 0,
    })),
  );
  stamped.sort((a, b) => b.mtime - a.mtime);
  const sessions = await Promise.all(
    stamped.slice(0, limit).map(({ file, mtime }) => readSession(file, mtime)),
  );
  return sessions.filter((s): s is AgentSession => s !== undefined);
}

export async function claudeHistorySummary({ projectsDir = defaultDir() }: HistoryOptions = {}) {
  const projects = await sessionFiles(projectsDir);
  return {
    sessions: projects.reduce((n, files) => n + files.length, 0),
    projects: projects.length,
  };
}
