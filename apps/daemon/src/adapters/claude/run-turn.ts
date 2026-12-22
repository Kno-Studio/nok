import { type ChildProcessWithoutNullStreams, spawn as nodeSpawn } from "node:child_process";
import type { AgentEvent } from "@nok/contracts";
import { createAsyncQueue } from "../../lib/async-queue.ts";
import { createLineSplitter } from "../../lib/ndjson.ts";
import type { McpHost } from "../../mcp/host.ts";
import type { RepoRef } from "../../mcp/types.ts";
import type { RunTurn, TurnInput } from "../types.ts";
import { registerApproveTool } from "./approval-tool.ts";
import { APPROVAL_ENV, buildClaudeArgs } from "./args.ts";
import { claudeCopy } from "./copy.ts";
import { claudeStdin } from "./input.ts";
import { createClaudeJobs } from "./jobs.ts";
import { writeMcpConfig } from "./mcp-config.ts";
import { createClaudeNormalizer } from "./normalize.ts";
import { createClaudeSubagents } from "./subagents.ts";

export type ClaudeProcess = Pick<
  ChildProcessWithoutNullStreams,
  "stdout" | "stderr" | "stdin" | "kill" | "on"
>;

export type SpawnClaude = (
  command: string,
  args: string[],
  options: { cwd: string; env: NodeJS.ProcessEnv },
) => ClaudeProcess;

export interface ClaudeAdapterOptions {
  command?: string;
  model?: string;
  spawn?: SpawnClaude;
  killAfterMs?: number;
  mcp?: { host: McpHost; url: () => string; configDir?: string };
}

interface TurnMcp {
  configPath: string;
  dispose: () => void;
}

function setUpMcp(
  mcp: NonNullable<ClaudeAdapterOptions["mcp"]>,
  repos: RepoRef[],
  requestApproval: TurnInput["requestApproval"],
  registerTools: TurnInput["registerTools"],
): TurnMcp {
  const registration = mcp.host.register({
    repos,
    registerTools: (server) => {
      registerTools?.(server);
      registerApproveTool(server, (request) =>
        requestApproval
          ? requestApproval(request)
          : Promise.resolve({ allow: false, message: "Nobody can approve actions in this run." }),
      );
    },
  });
  try {
    const config = writeMcpConfig({ url: mcp.url(), token: registration.token }, mcp.configDir);
    return {
      configPath: config.path,
      dispose: () => {
        config.remove();
        registration.unregister();
      },
    };
  } catch (err) {
    registration.unregister();
    throw err;
  }
}

const MAX_STDERR = 8_000;

export function pickModel(turnModel?: string, adapterModel?: string): string | undefined {
  const model = turnModel ?? adapterModel;
  return model && model !== "default" ? model : undefined;
}

const defaultSpawn: SpawnClaude = (command, args, options) =>
  nodeSpawn(command, args, { ...options, stdio: ["pipe", "pipe", "pipe"] });

/**
 * Runs one turn with the user's own, unmodified `claude` CLI. Nok never reads or passes
 * credentials: the CLI uses whatever login the user set up.
 */
export function createClaudeAdapter({
  command = "claude",
  model,
  spawn = defaultSpawn,
  killAfterMs = 5_000,
  mcp,
}: ClaudeAdapterOptions): RunTurn {
  return function runTurn({
    prompt,
    images = [],
    repos,
    resumeSessionId,
    branchAt,
    model: turnModel,
    systemPrompt,
    signal,
    requestApproval,
    registerTools,
    startJob,
    startSubagent,
    permission,
    env: turnEnv,
  }: TurnInput): AsyncIterable<AgentEvent> {
    const queue = createAsyncQueue<AgentEvent>();
    const normalizer = createClaudeNormalizer();
    let sawDone = false;
    // Claude ends its reply, then runs on until its background jobs finish and reports on them.
    let heldDone: AgentEvent | undefined;
    let aborted = false;
    let stderr = "";
    let killTimer: ReturnType<typeof setTimeout> | undefined;

    const emit = (event: AgentEvent) => {
      if (sawDone) return;
      if (event.type === "done") sawDone = true;
      queue.push(event);
    };
    const subagents = createClaudeSubagents(startSubagent);
    const approve: TurnInput["requestApproval"] =
      requestApproval && ((request) => (subagents.approver(request) ?? requestApproval)(request));
    let turnMcp: TurnMcp | undefined;
    const finish = (events: AgentEvent[]) => {
      for (const event of events) emit(event);
      clearTimeout(killTimer);
      turnMcp?.dispose();
      queue.end();
    };

    const [workdir, ...others] = repos;
    if (!workdir) {
      finish([
        { type: "error", message: claudeCopy.noRepos },
        { type: "done", reason: "failed" },
      ]);
      return queue;
    }
    const cwd = workdir.path;

    try {
      turnMcp = mcp ? setUpMcp(mcp, repos, approve, registerTools) : undefined;
    } catch (err) {
      finish([
        {
          type: "error",
          message: `Nok couldn't set up its tools: ${err instanceof Error ? err.message : err}`,
        },
        { type: "done", reason: "failed" },
      ]);
      return queue;
    }

    const args = buildClaudeArgs({
      resumeSessionId,
      branchAt,
      model: pickModel(turnModel, model),
      addDirs: others.map((r) => r.path),
      appendSystemPrompt: systemPrompt,
      mcpConfigPath: turnMcp?.configPath,
      permission,
      streamInput: images.length > 0,
    });
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...turnEnv, ...(turnMcp ? APPROVAL_ENV : {}) },
    });

    const jobs = createClaudeJobs({ cwd, startJob });
    const lines = createLineSplitter((line) => {
      jobs.push(line);
      if (subagents.push(line)) return;
      for (const event of normalizer.push(line)) {
        if (event.type === "done" && event.reason === "completed" && jobs.busy()) heldDone = event;
        else emit(event);
      }
    });
    child.stdout.on("data", (chunk: Buffer) => lines.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < MAX_STDERR) stderr += chunk.toString();
    });

    child.on("error", (err: NodeJS.ErrnoException) => {
      jobs.close();
      subagents.close();
      const message = err.code === "ENOENT" ? claudeCopy.notInstalled : err.message;
      finish([
        { type: "error", message },
        { type: "done", reason: "failed" },
      ]);
    });

    child.on("close", (code: number | null) => {
      lines.flush();
      jobs.close();
      subagents.close();
      if (sawDone) return finish([]);
      if (aborted) return finish([{ type: "done", reason: "interrupted" }]);
      if (heldDone) return finish([heldDone]);
      finish([
        { type: "error", message: claudeCopy.crashed(code, stderr) },
        { type: "done", reason: "failed" },
      ]);
    });

    const onAbort = () => {
      aborted = true;
      child.kill("SIGINT");
      killTimer = setTimeout(() => child.kill("SIGTERM"), killAfterMs);
    };
    if (signal?.aborted) onAbort();
    else signal?.addEventListener("abort", onAbort, { once: true });

    child.stdin.on("error", () => {
      // The process exited before reading stdin; `close` reports why.
    });
    claudeStdin(prompt, images).then(
      (input) => child.stdin.end(input),
      () => {
        // Ending the queue is left to `close`, which runs once the process is gone.
        emit({ type: "error", message: claudeCopy.imageMissing });
        emit({ type: "done", reason: "failed" });
        child.kill("SIGTERM");
      },
    );

    return queue;
  };
}
