import { timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Only local pages may open a socket to the daemon, so a website the user visits
 * cannot drive their agents. Requests with no Origin (CLI, tests) are allowed, and so are
 * exact `extra` origins such as the desktop app's own scheme.
 */
export function isAllowedOrigin(
  origin: string | undefined,
  extra: readonly string[] = [],
): boolean {
  if (origin === undefined) return true;
  if (extra.includes(origin)) return true;
  try {
    return LOCAL_HOSTS.has(new URL(origin).hostname);
  } catch {
    return false;
  }
}

/** The socket's `?token=` must match the daemon's per-launch token. */
export function hasToken(req: Pick<IncomingMessage, "url">, token: string): boolean {
  const given = new URL(req.url ?? "/", "http://local").searchParams.get("token") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
