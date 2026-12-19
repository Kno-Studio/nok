/** `/Users/ana/dev/api` → `~/dev/api`, for display only. */
export function shortPath(path: string): string {
  return path.replace(/^\/(?:Users|home)\/[^/]+(?=\/|$)/, "~");
}
