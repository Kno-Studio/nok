import type { RepoFile } from "@nok/contracts";

export const mention = (file: RepoFile, multiRepo: boolean) =>
  `@${multiRepo ? `${file.repo}/` : ""}${file.path}`;

function score(path: string, query: string): number {
  const p = path.toLowerCase();
  const q = query.toLowerCase();
  if (!q) return 1;
  const name = p.slice(p.lastIndexOf("/") + 1);
  if (name.startsWith(q)) return 4;
  if (name.includes(q)) return 3;
  if (p.includes(q)) return 2;
  let i = 0;
  for (const ch of p) if (ch === q[i]) i++;
  return i === q.length ? 1 : 0;
}

export function matchFiles(files: RepoFile[], query: string, limit = 8): RepoFile[] {
  return files
    .map((file) => ({ file, s: score(`${file.repo}/${file.path}`, query) }))
    .filter((m) => m.s > 0)
    .sort((a, b) => b.s - a.s || a.file.path.length - b.file.path.length)
    .slice(0, limit)
    .map((m) => m.file);
}

// The "@query" the caret sits in, if any: "@" at the start or after whitespace.
export function mentionAt(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const match = /(^|\s)@([^\s@]*)$/.exec(before);
  if (!match) return null;
  return { start: caret - (match[2]?.length ?? 0) - 1, query: match[2] ?? "" };
}
