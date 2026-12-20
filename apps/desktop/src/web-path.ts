import { existsSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";

/**
 * Maps a nok://app URL to a file in the web build. Unknown paths get index.html (the app
 * routes in the page); anything escaping the build folder gets nothing.
 */
export function resolveWebFile(webDir: string, url: string): string | null {
  const root = resolve(webDir);
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(url).pathname);
  } catch {
    return null;
  }
  const file = resolve(root, `.${pathname}`);
  if (file !== root && !file.startsWith(root + sep)) return null;
  if (existsSync(file) && statSync(file).isFile()) return file;
  return join(root, "index.html");
}

/** True for a URL on one of the app's origins; a bare prefix match would let :51730 pass for :5173. */
export function isAppUrl(url: string | undefined, origins: readonly string[]): boolean {
  if (!url) return false;
  return origins.some((o) => url === o || url.startsWith(`${o}/`));
}
