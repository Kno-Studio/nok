import { type AgentStatus, type ClientRequest, PROTOCOL_VERSION } from "@nok/contracts";
import type { PushLog } from "./orchestrator/push-log.ts";
import type { ThreadManager } from "./orchestrator/threads.ts";
import { DAEMON_VERSION } from "./version.ts";

export interface HandlerDeps {
  threads: ThreadManager;
  repo: { path: string; name: string };
  agentStatus: () => Promise<AgentStatus>;
  log: PushLog;
}

/** Runs one validated request and returns its result. Throws RpcError for expected failures. */
export function createHandler({ threads, repo, agentStatus, log }: HandlerDeps) {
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
      case "thread.approve":
        threads.approve(req.params.threadId, req.params.approvalId, req.params.decision);
        return { ok: true };
      case "threads.snapshot":
        return log.snapshot();
    }
  };
}

export type Handler = ReturnType<typeof createHandler>;
