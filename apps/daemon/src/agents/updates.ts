import { z } from "zod";

const Release = z.looseObject({ version: z.string() });

const HOUR = 60 * 60 * 1000;

/** True when `latest` is a higher release than `installed`; anything unreadable is not newer. */
export function isNewer(latest: string, installed: string): boolean {
  const parts = (version: string) => /^(\d+)\.(\d+)\.(\d+)/.exec(version)?.slice(1).map(Number);
  const [a, b] = [parts(latest), parts(installed)];
  if (!a || !b) return false;
  const at = a.findIndex((n, i) => n !== b[i]);
  return at >= 0 && (a[at] ?? 0) > (b[at] ?? 0);
}

/**
 * The newest published version of an agent's CLI, from the public npm registry. Asked at most
 * every few hours, and null when offline: it's only ever a hint.
 */
export function createReleaseCheck({
  url,
  fetchJson = async (u) =>
    (await fetch(u, { signal: AbortSignal.timeout(3000) })).json() as Promise<unknown>,
  maxAgeMs = 6 * HOUR,
  now = Date.now,
}: {
  url: string;
  fetchJson?: (url: string) => Promise<unknown>;
  maxAgeMs?: number;
  now?: () => number;
}): () => Promise<string | null> {
  let kept: { at: number; version: Promise<string | null> } | undefined;
  return () => {
    if (kept && now() - kept.at < maxAgeMs) return kept.version;
    const version = fetchJson(url).then((json) => Release.parse(json).version);
    const entry = {
      at: now(),
      version: version.catch(() => {
        if (kept === entry) kept = undefined;
        return null;
      }),
    };
    kept = entry;
    return entry.version;
  };
}
