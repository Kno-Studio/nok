import {
  type AgentStatus,
  type ClientRequest,
  PROTOCOL_VERSION,
  type RepoInfo,
  type ServerMessage,
} from "@nok/contracts";
import type { PushLog } from "./orchestrator/push-log.ts";
import type { ThreadManager } from "./orchestrator/threads.ts";
import { inspectRepo } from "./spaces/git.ts";
import type { SpaceStore } from "./spaces/store.ts";
import { DAEMON_VERSION } from "./version.ts";

export interface HandlerDeps {
  threads: ThreadManager;
  spaces: SpaceStore;
  agentStatus: () => Promise<AgentStatus>;
  suggestRepos: () => Promise<RepoInfo[]>;
  log: PushLog;
  /** Sends a message to every connected client. */
  broadcast: (msg: ServerMessage) => void;
}

/** Runs one validated request and returns its result. Throws RpcError for expected failures. */
export function createHandler({
  threads,
  spaces,
  agentStatus,
  suggestRepos,
  log,
  broadcast,
}: HandlerDeps) {
  const spacesChanged = async () =>
    broadcast({ kind: "spaces_changed", spaces: await spaces.list() });

  return async function handle(req: ClientRequest): Promise<unknown> {
    switch (req.method) {
      case "ping":
        return { pong: true, at: Date.now() };
      case "hello":
        return { protocolVersion: PROTOCOL_VERSION, daemonVersion: DAEMON_VERSION };
      case "agent.status":
        return agentStatus();
      case "thread.start":
        // Throws not_found for a removed space before any thread exists.
        spaces.repoPaths(req.params.spaceId);
        return {
          threadId: threads.start(
            req.params.prompt,
            req.params.spaceId,
            req.params.mode,
            req.params.model,
          ),
        };
      case "thread.changes":
        return { repos: await threads.changes(req.params.threadId) };
      case "thread.commit":
        return { commits: await threads.commit(req.params.threadId, req.params.message) };
      case "thread.model":
        threads.setModel(req.params.threadId, req.params.model);
        return { ok: true };
      case "thread.discard":
        await threads.discard(req.params.threadId);
        return { ok: true };
      case "thread.send":
        threads.send(req.params.threadId, req.params.prompt);
        return { ok: true };
      case "thread.interrupt":
        threads.interrupt(req.params.threadId);
        return { ok: true };
      case "thread.approve":
        threads.approve(req.params.threadId, req.params.approvalId, req.params.decision);
        return { ok: true };
      case "threads.snapshot":
        return log.snapshot();
      case "spaces.list":
        return { spaces: await spaces.list() };
      case "space.create": {
        const first = spaces.isEmpty();
        const space = await spaces.create(req.params.name, req.params.repoPaths);
        if (first) threads.adopt(space.id);
        await spacesChanged();
        return space;
      }
      case "space.update": {
        const { spaceId, ...changes } = req.params;
        const space = await spaces.update(spaceId, changes);
        await spacesChanged();
        return space;
      }
      case "space.remove":
        spaces.remove(req.params.spaceId);
        await spacesChanged();
        return { ok: true };
      case "repos.suggest":
        return { repos: await suggestRepos() };
      case "repo.inspect":
        return inspectRepo(req.params.path);
    }
  };
}

export type Handler = ReturnType<typeof createHandler>;
