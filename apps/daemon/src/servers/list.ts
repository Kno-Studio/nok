import { realpath } from "node:fs/promises";
import type { DevServer } from "@nok/contracts";
import type { RepoRef } from "../mcp/types.ts";
import { listening } from "./lsof.ts";

const ANSWER_MS = 1000;
const MAX_HTML = 64 * 1024;
const MAX_KNOWN = 200;

export interface Place extends RepoRef {
  elsewhere: boolean;
}

/** Null when it doesn't speak HTTP; `slow` when it hasn't answered yet. */
export type Probe = (port: number) => Promise<{ title: string | null; slow?: boolean } | null>;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };

/** Loads the first page, as a browser would, for its title. */
export const probeHttp: Probe = async (port) => {
  const signal = AbortSignal.timeout(ANSWER_MS);
  try {
    const res = await fetch(`http://localhost:${port}/`, {
      signal,
      headers: { accept: "text/html" },
    });
    let html = "";
    if (res.headers.get("content-type")?.includes("html")) {
      const decoder = new TextDecoder();
      for await (const part of res.body ?? []) {
        html += decoder.decode(part, { stream: true });
        if (html.length > MAX_HTML || /<\/title>/i.test(html)) break;
      }
    } else await res.body?.cancel();
    const title = html
      .match(/<title[^>]*>([^<]*)/i)?.[1]
      ?.replace(/&(amp|lt|gt|quot|#39);/g, (_all, name: string) => ENTITIES[name] ?? "")
      .replace(/\s+/g, " ")
      .trim();
    return { title: title?.slice(0, 120) || null };
  } catch {
    return signal.aborted ? { title: null, slow: true } : null;
  }
};

const inside = (folder: string, root: string) => folder === root || folder.startsWith(`${root}/`);

/** Finds the web servers that run from some repos. */
export function createServerList({ find = listening, probe = probeHttp } = {}) {
  /** One process on one port stays what it is. */
  const known = new Map<string, Awaited<ReturnType<Probe>>>();

  async function look(pid: number, port: number) {
    const key = `${pid}:${port}`;
    const before = known.get(key);
    if (before !== undefined) return before;
    const found = await probe(port);
    if (!found?.slow) {
      if (known.size >= MAX_KNOWN) known.clear();
      known.set(key, found);
    }
    return found;
  }

  return async function list(places: Place[]): Promise<DevServer[]> {
    const real = await Promise.all(
      places.map(async (p) => ({ ...p, path: await realpath(p.path).catch(() => p.path) })),
    );
    // A worktree may be inside the repo it's from.
    real.sort((a, b) => b.path.length - a.path.length);
    const all = await find();
    const servers = await Promise.all(
      all.map(async ({ pid, port, cwd }): Promise<DevServer | null> => {
        const place = real.find((p) => inside(cwd, p.path));
        const page = place && (await look(pid, port));
        if (!page) return null;
        const { name: repo, elsewhere } = place;
        return { url: `http://localhost:${port}/`, port, repo, title: page.title, elsewhere };
      }),
    );
    const byPort = new Map(servers.flatMap((s) => (s ? [[s.port, s] as const] : [])));
    return [...byPort.values()].sort((a, b) => a.port - b.port);
  };
}

export type ServerList = ReturnType<typeof createServerList>;
