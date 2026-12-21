import type { AgentSession } from "@nok/contracts";
import type { AppServerPool } from "./app-server.ts";
import type { ThreadListParams } from "./protocol/index.ts";
import { ThreadPage } from "./schema.ts";

const TITLE_MAX = 80;
const PAGE = 100;
const MAX_PAGES = 5;

function titleOf(text: string): string | undefined {
  const line = text.trim().split("\n")[0]?.trim();
  if (!line || line.startsWith("<")) return undefined;
  return line.length > TITLE_MAX ? `${line.slice(0, TITLE_MAX - 1)}…` : line;
}

async function listThreads(pool: AppServerPool) {
  const { rpc } = await pool.connect();
  const threads: ThreadPage["data"] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const params: ThreadListParams = { cursor, limit: PAGE, sortKey: "updated_at" };
    const reply = ThreadPage.parse(await rpc.request("thread/list", params));
    threads.push(...reply.data);
    cursor = reply.nextCursor ?? null;
    if (!cursor) break;
  }
  // Threads Nok started are already in its sidebar.
  return threads.filter((t) => t.originator !== "nok");
}

/** The user's own Codex sessions, asked from Codex itself (`thread/list`), newest first. */
export async function listCodexSessions(pool: AppServerPool): Promise<AgentSession[]> {
  return (await listThreads(pool)).flatMap((t) => {
    const title = titleOf(t.name ?? "") ?? titleOf(t.preview);
    return title
      ? [{ agent: "codex" as const, id: t.id, cwd: t.cwd, title, updatedAt: t.updatedAt * 1000 }]
      : [];
  });
}

export async function codexHistorySummary(pool: AppServerPool) {
  const threads = await listThreads(pool);
  return { sessions: threads.length, projects: new Set(threads.map((t) => t.cwd)).size };
}
