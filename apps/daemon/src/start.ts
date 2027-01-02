import type { AgentId, ThreadPush } from "@nok/contracts";
import { builtInAgents, createAgentRegistry } from "./agents/registry.ts";
import { createBrowserRelay } from "./browser/relay.ts";
import { createEventStore } from "./db/event-store.ts";
import { lockData } from "./db/lock.ts";
import { defaultDbPath, openDb } from "./db/open.ts";
import { createAttachments } from "./files/attachments.ts";
import { serverPlaces } from "./files/roots.ts";
import { createHandler } from "./handlers.ts";
import { createHub } from "./hub.ts";
import { type Logger, silentLogger } from "./log.ts";
import { createMcpHost, MCP_PATH } from "./mcp/host.ts";
import { useRgBinary } from "./mcp/rg.ts";
import { readLayeredMemory } from "./memory/layers.ts";
import { createPushLog } from "./orchestrator/push-log.ts";
import { createThreadManager, type ThreadManager } from "./orchestrator/threads.ts";
import { createRuleStore } from "./permissions/rules.ts";
import { createProfileStore } from "./profiles/store.ts";
import { spawnNodePty } from "./pty/node-pty.ts";
import { createTerminals } from "./pty/terminals.ts";
import { startServer } from "./server.ts";
import { createServerList } from "./servers/list.ts";
import { importSkills, listSkills } from "./setup/skills.ts";
import { labelRepos } from "./spaces/labels.ts";
import { createSpaceStore } from "./spaces/store.ts";
import { suggestRepos } from "./spaces/suggest.ts";
import { browserTools } from "./tools/browser.ts";
import { serverTools } from "./tools/servers.ts";
import { terminalTools } from "./tools/terminal.ts";

export interface DaemonOptions {
  /** 0 picks a free port. */
  port: number;
  /** Per-launch secret every WebSocket must present. */
  token: string;
  /** Page origins allowed besides localhost, e.g. the desktop app's "nok://app". */
  origins?: readonly string[];
  dbPath?: string;
  /** Agent binaries outside PATH, or replay scripts in development. */
  commands?: Partial<Record<AgentId, string>>;
  /** Development only: keeps test worktrees out of ~/.nok. */
  worktreesDir?: string;
  /** Set when running bundled (Electron), where node_modules paths don't exist. */
  native?: { sqlite?: string; migrations?: string; ripgrep?: string };
  log?: Logger;
}

export interface RunningDaemon {
  port: number;
  url: string;
  close: () => Promise<void>;
}

// Status changes only: ids and states, never prompts or output.
function logPush(log: Logger, push: ThreadPush): void {
  if (push.kind === "thread_status") {
    log.info("thread status", { threadId: push.threadId, status: push.status });
  } else if (push.kind === "approval_requested" || push.kind === "thread_deleted") {
    log.info(push.kind, { threadId: push.threadId });
  }
}

export async function startDaemon(options: DaemonOptions): Promise<RunningDaemon> {
  const dbPath = options.dbPath ?? defaultDbPath();
  // Before the database opens: opening can change it.
  const lock = lockData(dbPath, { nativeBinding: options.native?.sqlite });
  try {
    const daemon = await start(options, dbPath);
    return { ...daemon, close: () => daemon.close().finally(lock.release) };
  } catch (err) {
    lock.release();
    throw err;
  }
}

async function start(options: DaemonOptions, dbPath: string): Promise<RunningDaemon> {
  const log = options.log ?? silentLogger;
  if (options.native?.ripgrep) useRgBinary(options.native.ripgrep);
  const db = openDb(dbPath, {
    nativeBinding: options.native?.sqlite,
    migrationsDir: options.native?.migrations,
  });
  const hub = createHub();
  const attachments = createAttachments();
  const pushes = createPushLog(createEventStore(db), (images) => {
    try {
      attachments.remove(images);
    } catch (err) {
      // An image that can't be removed mustn't keep the thread, or stop Nok from starting.
      log.error("couldn't remove images", { code: (err as NodeJS.ErrnoException).code });
    }
  });
  const spaces = createSpaceStore(db);
  const profiles = createProfileStore(db);
  // Threads of a removed space still restore, so a missing space or profile means "none".
  const profileOf = (spaceId: string | undefined) => {
    try {
      return spaceId ? profiles.get(spaces.profileOf(spaceId)) : undefined;
    } catch {
      return undefined;
    }
  };
  const mcp = createMcpHost();
  let mcpUrl = "";
  const agents = createAgentRegistry(
    builtInAgents({ mcp: { host: mcp, url: () => mcpUrl }, commands: options.commands }),
  );
  const terminals = createTerminals({ spawn: spawnNodePty, broadcast: hub.broadcast });
  const browser = createBrowserRelay({ broadcast: hub.broadcast });
  const servers = createServerList();
  const threads: ThreadManager = createThreadManager({
    adapters: agents.adapters,
    publish: (push) => {
      const stored = pushes.append(push);
      if (!stored) return;
      logPush(log, stored);
      hub.broadcast(stored);
    },
    reposFor: (spaceId) => labelRepos(spaces.repoPaths(spaceId)),
    readMemory: (spaceId) => readLayeredMemory({ profileId: profileOf(spaceId)?.id }),
    checksChanges: (spaceId) => spaces.checksChanges(spaceId),
    gitIdentity: (spaceId) => profileOf(spaceId)?.git ?? null,
    canFullAccess: (spaceId) => spaces.isTrusted(spaceId),
    rules: createRuleStore({ isTrusted: (path) => spaces.isRepoTrusted(path) }),
    startJob: terminals.openJob,
    closeTerminals: (threadId) => terminals.closeThread(threadId),
    toolsFor: (scope) => (server) => {
      terminalTools(terminals, scope)(server);
      browserTools(browser, scope)(server);
      serverTools(() => servers(serverPlaces({ spaces, threads }, scope.spaceId, scope.threadId)))(
        server,
      );
    },
    worktreesDir: options.worktreesDir,
  });
  threads.restore(pushes);
  // Ask early so the first status check doesn't wait on the agents.
  agents.warm();
  const skillOptions = { sources: agents.skillDirs };
  const handle = createHandler({
    threads,
    spaces,
    profiles,
    attachments,
    log: pushes,
    terminals,
    browser,
    servers,
    agentStatus: agents.status,
    suggestRepos: () => suggestRepos({ otherSessions: agents.history.sessions }),
    history: agents.history,
    setup: {
      scan: async () => ({ skills: await listSkills(skillOptions) }),
      importSkills: (paths) => importSkills(paths, skillOptions),
    },
    broadcast: hub.broadcast,
  });

  const server = await startServer({
    port: options.port,
    handle,
    hub,
    mcp,
    token: options.token,
    origins: options.origins,
  });
  mcpUrl = `http://127.0.0.1:${server.port}${MCP_PATH}`;
  log.info("daemon started", {
    port: server.port,
    customClaude: Boolean(options.commands?.claude),
    customCodex: Boolean(options.commands?.codex),
  });
  return {
    port: server.port,
    url: `ws://127.0.0.1:${server.port}`,
    close: async () => {
      terminals.closeAll();
      // Stops Codex app-server processes too.
      agents.close();
      await server.close();
      log.info("daemon stopped");
    },
  };
}
