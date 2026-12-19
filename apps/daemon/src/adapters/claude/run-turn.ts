import { type ChildProcessWithoutNullStreams, spawn as nodeSpawn } from "node:child_process";
import type { AgentEvent } from "@nok/contracts";
import { createAsyncQueue } from "../../lib/async-queue.ts";
import type { RunTurn, TurnInput } from "../types.ts";
import { buildClaudeArgs } from "./args.ts";
import { claudeCopy } from "./copy.ts";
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
}: ClaudeAdapterOptions): RunTurn {
  return function runTurn({
    prompt,
    resumeSessionId,
    signal,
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
    const finish = (events: AgentEvent[]) => {
      for (const event of events) emit(event);
      clearTimeout(killTimer);
      queue.end();
    };

    const child = spawn(command, buildClaudeArgs({ resumeSessionId, model }), {
      cwd,
      env: process.env,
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
