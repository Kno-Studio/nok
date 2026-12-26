import type { Space } from "@nok/contracts";

/** The space's repo that a folder is in. */
export const repoHolding = (space: Space, path: string) =>
  space.repos.find((r) => path === r.path || path.startsWith(`${r.path}/`));

export function shortPath(path: string): string {
  return path.replace(/^\/(?:Users|home)\/[^/]+(?=\/|$)/, "~");
}
