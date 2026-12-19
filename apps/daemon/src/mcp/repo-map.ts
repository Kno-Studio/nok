import { posix } from "node:path";
import { z } from "zod";
import { runRg } from "./rg.ts";
import { type RepoRef, type TextResult, text } from "./types.ts";

export const repoMapInput = {
  path: z
    .string()
    .optional()
    .describe("Folder to map, relative to the repo root (default: the root)."),
  depth: z.number().int().min(1).max(8).optional().describe("Folder levels to expand (default 3)."),
  repo: z.string().optional().describe("Repo name, when the workspace has several (default: all)."),
};

const MAX_FILES = 50_000;
const MAX_LINES = 500;

interface Dir {
  dirs: Map<string, Dir>;
  files: string[];
  count: number;
}

const newDir = (): Dir => ({ dirs: new Map(), files: [], count: 0 });

function insert(root: Dir, file: string): void {
  const parts = file.split("/");
  let dir = root;
  dir.count++;
  for (const part of parts.slice(0, -1)) {
    let next = dir.dirs.get(part);
    if (!next) {
      next = newDir();
      dir.dirs.set(part, next);
    }
    next.count++;
    dir = next;
  }
  dir.files.push(parts.at(-1) as string);
}

function render(dir: Dir, depth: number, indent: string, out: string[]): void {
  for (const [name, child] of [...dir.dirs].sort(([a], [b]) => a.localeCompare(b))) {
    if (depth <= 1) {
      out.push(`${indent}${name}/ (${child.count} ${child.count === 1 ? "file" : "files"})`);
    } else {
      out.push(`${indent}${name}/`);
      render(child, depth - 1, `${indent}  `, out);
    }
  }
  for (const file of dir.files.sort((a, b) => a.localeCompare(b))) out.push(`${indent}${file}`);
}

/** nok_repo_map: the file tree of each repo, skipping ignored files, deep folders folded into counts. */
export async function repoMap(
  repos: RepoRef[],
  { path = ".", depth = 3, repo }: z.infer<z.ZodObject<typeof repoMapInput>>,
): Promise<TextResult> {
  const chosen = repo ? repos.filter((r) => r.name === repo) : repos;
  if (chosen.length === 0) return text(`No repo named ${JSON.stringify(repo)}.`, true);
  const folder = posix.normalize(path.replaceAll("\\", "/"));
  if (folder.startsWith("..") || posix.isAbsolute(folder)) {
    return text("`path` must be inside the repo.", true);
  }

  const out: string[] = [];
  for (const r of chosen) {
    const result = await runRg(["--files", "--color", "never", "--", folder], {
      cwd: r.path,
      maxLines: MAX_FILES,
    });
    if (result.error) return text(`Could not list ${r.name}: ${result.error}`, true);
    const root = newDir();
    for (const file of result.lines) insert(root, file.replace(/^\.\//, ""));
    out.push(`${r.name}/${folder === "." ? "" : `${folder}/`} (${root.count} files)`);
    render(folder === "." ? root : descend(root, folder), depth, "  ", out);
  }

  if (out.length > MAX_LINES) {
    const hidden = out.length - MAX_LINES;
    return text(
      `${out.slice(0, MAX_LINES).join("\n")}\n… ${hidden} more lines; map a subfolder or lower depth.`,
    );
  }
  return text(out.join("\n"));
}

function descend(root: Dir, folder: string): Dir {
  let dir = root;
  for (const part of folder.split("/")) dir = dir.dirs.get(part) ?? newDir();
  return dir;
}
