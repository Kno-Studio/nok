import { basename } from "node:path";
import type { RepoRef } from "../mcp/types.ts";

export function labelRepos(paths: string[]): RepoRef[] {
  const used = new Map<string, number>();
  return paths.map((path) => {
    const base = basename(path);
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return { name: n === 1 ? base : `${base}-${n}`, path };
  });
}
