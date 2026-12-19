import { type AgentStatus, type ClientRequest, PROTOCOL_VERSION } from "@nok/contracts";
import type { ThreadManager } from "./orchestrator/threads.ts";
import { DAEMON_VERSION } from "./version.ts";

export interface HandlerDeps {
  threads: ThreadManager;
  repo: { path: string; name: string };
  agentStatus: () => Promise<AgentStatus>;
}

/** Runs one validated request and returns its result. Throws RpcError for expected failures. */
export function createHandler({ threads, repo, agentStatus }: HandlerDeps) {
  return async function handle(req: ClientRequest): Promise<unknown> {
    switch (req.method) {
      case "ping":
        return { pong: true, at: Date.now() };
      case "hello":
        return { protocolVersion: PROTOCOL_VERSION, daemonVersion: DAEMON_VERSION, repo };
      case "agent.status":
        return agentStatus();
      case "thread.start":
        return { threadId: threads.start(req.params.prompt) };
      case "thread.send":
        threads.send(req.params.threadId, req.params.prompt);
        return { ok: true };
      case "thread.interrupt":
        threads.interrupt(req.params.threadId);
        return { ok: true };
    }
  };
}

export type Handler = ReturnType<typeof createHandler>;
