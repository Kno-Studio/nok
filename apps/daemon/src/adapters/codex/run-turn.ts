import type { AgentEvent } from "@nok/contracts";
import { createAsyncQueue } from "../../lib/async-queue.ts";
import type { McpHost } from "../../mcp/host.ts";
import type { RepoRef, TurnContext } from "../../mcp/types.ts";
import type { RunTurn, TurnInput } from "../types.ts";
import type { AppServer, AppServerPool } from "./app-server.ts";
import { createApprovalHandler } from "./approvals.ts";
import { codexCopy } from "./copy.ts";
import { trackCommands } from "./jobs.ts";
import { createCodexNormalizer } from "./normalize.ts";
import { forkParams, threadParams, turnParams } from "./params.ts";
import type { TurnInterruptParams } from "./protocol/index.ts";
import { ThreadStarted, TurnStarted } from "./schema.ts";
import { createCodexSubagents } from "./subagents.ts";

export interface CodexAdapterOptions {
  pool: AppServerPool;
  mcp?: { host: McpHost; url: () => string };
  killAfterMs?: number;
}

/** A Codex thread loaded in the running app-server, with its Nok MCP token. */
interface Loaded {
  server: AppServer;
  ctx: TurnContext;
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

export function createCodexAdapter({
  pool,
  mcp,
  killAfterMs = 5_000,
}: CodexAdapterOptions): RunTurn {
  const loaded = new Map<string, Loaded>();
  const subagents = createCodexSubagents(pool);

  /** Starts or resumes the Codex thread in this app-server; MCP and memory go in here. */
  async function openThread(server: AppServer, input: TurnInput, repos: RepoRef[]) {
    const { resumeSessionId, branchAt } = input;
    const known = resumeSessionId && !branchAt ? loaded.get(resumeSessionId) : undefined;
    if (known?.server === server && resumeSessionId) {
      known.ctx.repos = repos;
      known.ctx.registerTools = input.registerTools;
      return { threadId: resumeSessionId, fresh: false };
    }
    const ctx: TurnContext = { repos, registerTools: input.registerTools };
    const registration = mcp?.host.register(ctx);
    const params = threadParams({
      cwd: repos[0]?.path ?? "",
      model: input.model,
      instructions: input.systemPrompt,
      mcp: registration && mcp ? { url: mcp.url(), token: registration.token } : undefined,
      permission: input.permission,
    });
    try {
      const reply = !resumeSessionId
        ? await server.rpc.request("thread/start", params)
        : branchAt
          ? await server.rpc.request("thread/fork", forkParams(params, resumeSessionId, branchAt))
          : await server.rpc.request("thread/resume", { ...params, threadId: resumeSessionId });
      const threadId = ThreadStarted.parse(reply).thread.id;
      loaded.set(threadId, { server, ctx });
      void server.exited.then(() => {
        registration?.unregister();
        if (loaded.get(threadId)?.server === server) loaded.delete(threadId);
      });
      return { threadId, fresh: !resumeSessionId || Boolean(branchAt) };
    } catch (err) {
      registration?.unregister();
      throw err;
    }
  }

  return function runTurn(input: TurnInput): AsyncIterable<AgentEvent> {
    const queue = createAsyncQueue<AgentEvent>();
    let ended = false;
    const cleanups: (() => void)[] = [];
    const emit = (event: AgentEvent) => {
      if (ended) return;
      queue.push(event);
      if (event.type === "done") finish();
    };
    const finish = () => {
      if (ended) return;
      ended = true;
      for (const cleanup of cleanups) cleanup();
      queue.end();
    };
    const fail = (text: string) => {
      emit({ type: "error", message: text });
      emit({ type: "done", reason: "failed" });
    };

    const repos = input.repos;
    const cwd = repos[0]?.path;
    if (!cwd) {
      fail(codexCopy.noRepos);
      return queue;
    }

    void (async () => {
      let server: AppServer;
      let threadId: string;
      try {
        server = await pool.connect();
        const opened = await openThread(server, input, repos);
        threadId = opened.threadId;
        if (opened.fresh) emit({ type: "session_started", provider: "codex", sessionId: threadId });
      } catch (err) {
        fail(message(err));
        return;
      }

      let turnId: string | undefined;
      const normalizer = createCodexNormalizer({ threadId, cwd });
      cleanups.push(
        server.rpc.onNotification((method, params) => {
          for (const event of normalizer.push(method, params)) emit(event);
        }),
        pool.handle(
          threadId,
          createApprovalHandler({
            requestApproval: input.requestApproval,
            inputFor: normalizer.inputFor,
            steer: (text) => {
              const input = [{ type: "text", text, text_elements: [] }];
              server.rpc
                .request("turn/steer", { threadId, expectedTurnId: turnId, input })
                .catch(() => {});
            },
          }),
        ),
      );
      if (input.startSubagent) {
        subagents.follow(server, threadId, { cwd, startSubagent: input.startSubagent });
      }
      if (input.startJob) {
        const commands = trackCommands({ server, threadId, cwd, startJob: input.startJob });
        cleanups.push(commands.release);
      }
      void server.exited.then((err) => fail(err.message));

      let killTimer: ReturnType<typeof setTimeout> | undefined;
      cleanups.push(() => clearTimeout(killTimer));
      const interrupt = () => {
        if (!turnId || ended) return;
        const params: TurnInterruptParams = { threadId, turnId };
        server.rpc.request("turn/interrupt", params).catch(() => {});
        killTimer = setTimeout(() => emit({ type: "done", reason: "interrupted" }), killAfterMs);
      };
      if (input.signal?.aborted) {
        emit({ type: "done", reason: "interrupted" });
        return;
      }
      input.signal?.addEventListener("abort", interrupt, { once: true });
      cleanups.push(() => input.signal?.removeEventListener("abort", interrupt));

      try {
        const reply = await server.rpc.request(
          "turn/start",
          turnParams({
            threadId,
            prompt: input.prompt,
            images: input.images,
            repos,
            model: input.model,
            effort: input.effort,
            permission: input.permission,
          }),
        );
        turnId = TurnStarted.shape.turn.parse((reply as { turn?: unknown })?.turn).id;
        if (input.signal?.aborted) interrupt();
      } catch (err) {
        fail(message(err));
      }
    })();

    return queue;
  };
}
