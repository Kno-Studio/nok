import { type ChildProcessWithoutNullStreams, spawn as nodeSpawn } from "node:child_process";
import { basename } from "node:path";
import type { AgentEvent } from "@nok/contracts";
import { createAsyncQueue } from "../../lib/async-queue.ts";
import type { McpHost } from "../../mcp/host.ts";
import type { RunTurn, TurnInput } from "../types.ts";
import { registerApproveTool } from "./approval-tool.ts";
import { APPROVAL_ENV, buildClaudeArgs } from "./args.ts";
import { claudeCopy } from "./copy.ts";
import { writeMcpConfig } from "./mcp-config.ts";
import { createLineSplitter } from "./ndjson.ts";
import { createClaudeNormalizer } from "./normalize.ts";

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
  /** Folder Claude runs in. */
  cwd: string;
  command?: string;
  model?: string;
  /** Injected in tests so no real process starts. */
  spawn?: SpawnClaude;
  /** How long after SIGINT before SIGTERM. */
  killAfterMs?: number;
  /**
   * Nok's MCP server. With it, Claude gets nok_search / nok_repo_map and asks the user through
   * Nok's approve tool; without it, anything that needs approval is denied.
   */
  mcp?: { host: McpHost; url: () => string; configDir?: string };
}

interface TurnMcp {
  configPath: string;
  dispose: () => void;
}

function setUpMcp(
  mcp: NonNullable<ClaudeAdapterOptions["mcp"]>,
  cwd: string,
  requestApproval: TurnInput["requestApproval"],
): TurnMcp {
  const registration = mcp.host.register({
    repos: [{ name: basename(cwd), path: cwd }],
    registerTools: (server) =>
      registerApproveTool(server, (request) =>
        requestApproval
          ? requestApproval(request)
          : Promise.resolve({ allow: false, message: "Nobody can approve actions in this run." }),
      ),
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

const defaultSpawn: SpawnClaude = (command, args, options) =>
  nodeSpawn(command, args, { ...options, stdio: ["pipe", "pipe", "pipe"] });

/**
 * Runs one turn with the user's own, unmodified `claude` CLI. Nok never reads or passes
 * credentials: the CLI uses whatever login the user set up.
 */
export function createClaudeAdapter({
  cwd,
  command = "claude",
  model,
  spawn = defaultSpawn,
  killAfterMs = 5_000,
  mcp,
}: ClaudeAdapterOptions): RunTurn {
  return function runTurn({
    prompt,
    resumeSessionId,
    systemPrompt,
    signal,
    requestApproval,
  }: TurnInput): AsyncIterable<AgentEvent> {
    const queue = createAsyncQueue<AgentEvent>();
    const normalizer = createClaudeNormalizer();
    let sawDone = false;
    let aborted = false;
    let stderr = "";
    let killTimer: ReturnType<typeof setTimeout> | undefined;

    const emit = (event: AgentEvent) => {
      if (sawDone) return;
      if (event.type === "done") sawDone = true;
      queue.push(event);
    };
    let turnMcp: TurnMcp | undefined;
    const finish = (events: AgentEvent[]) => {
      for (const event of events) emit(event);
      clearTimeout(killTimer);
      turnMcp?.dispose();
      queue.end();
    };

    try {
      turnMcp = mcp ? setUpMcp(mcp, cwd, requestApproval) : undefined;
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
      model,
      appendSystemPrompt: systemPrompt,
      mcpConfigPath: turnMcp?.configPath,
    });
    const child = spawn(command, args, {
      cwd,
      env: turnMcp ? { ...process.env, ...APPROVAL_ENV } : process.env,
    });

    const lines = createLineSplitter((line) => {
      for (const event of normalizer.push(line)) emit(event);
    });
    child.stdout.on("data", (chunk: Buffer) => lines.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < MAX_STDERR) stderr += chunk.toString();
    });

    child.on("error", (err: NodeJS.ErrnoException) => {
      const message = err.code === "ENOENT" ? claudeCopy.notInstalled : err.message;
      finish([
        { type: "error", message },
        { type: "done", reason: "failed" },
      ]);
    });

    child.on("close", (code: number | null) => {
      lines.flush();
      if (sawDone) return finish([]);
      if (aborted) return finish([{ type: "done", reason: "interrupted" }]);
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
    child.stdin.end(prompt);

    return queue;
  };
}
