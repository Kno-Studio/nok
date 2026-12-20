import { spawn as nodeSpawn } from "node:child_process";
import { tmpdir } from "node:os";
import type { AgentModel } from "@nok/contracts";
import { z } from "zod";
import { createLineSplitter } from "./ndjson.ts";
import type { SpawnClaude } from "./run-turn.ts";

/** Offered when Claude Code can't be asked: no --model, so Claude Code's own setting. */
export const DEFAULT_ONLY: AgentModel[] = [
  { id: "default", label: "Default", description: null, more: false },
];

/**
 * Only the model list is read from the reply. The reply also carries account details and
 * settings; Nok never reads or keeps those.
 */
const InitializeReply = z.looseObject({
  type: z.literal("control_response"),
  response: z.looseObject({
    request_id: z.literal("models"),
    response: z.looseObject({
      models: z
        .array(
          z.looseObject({
            value: z.string().min(1),
            displayName: z.string().min(1),
            description: z.string().optional(),
            overflow: z.boolean().optional(),
          }),
        )
        .optional(),
    }),
  }),
});

/**
 * The handshake's flags: stream-json in and out, the user's hooks and MCP servers off (this
 * only asks a question), no prompt ever sent, so no model runs and no tokens are used.
 */
export const MODELS_ARGS = [
  "-p",
  "--input-format",
  "stream-json",
  "--output-format",
  "stream-json",
  "--verbose",
  "--settings",
  JSON.stringify({ disableAllHooks: true }),
  "--strict-mcp-config",
];

const INITIALIZE = `${JSON.stringify({
  type: "control_request",
  request_id: "models",
  request: { subtype: "initialize" },
})}\n`;

const defaultSpawn: SpawnClaude = (command, args, options) =>
  nodeSpawn(command, args, { ...options, stdio: ["pipe", "pipe", "pipe"] });

export interface ListModelsOptions {
  command?: string;
  spawn?: SpawnClaude;
  timeoutMs?: number;
}

/**
 * Asks Claude Code which models this account can use, through the CLI's own `initialize`
 * handshake (the one the Agent SDK uses for its model list). Never rejects: anything that goes
 * wrong yields an empty list.
 */
export function listClaudeModels({
  command = "claude",
  spawn = defaultSpawn,
  timeoutMs = 15_000,
}: ListModelsOptions = {}): Promise<AgentModel[]> {
  return new Promise((resolve) => {
    let done = false;
    let child: ReturnType<SpawnClaude> | undefined;
    const finish = (models: AgentModel[]) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child?.kill("SIGTERM");
      resolve(models);
    };
    const timer = setTimeout(() => finish([]), timeoutMs);
    try {
      child = spawn(command, MODELS_ARGS, { cwd: tmpdir(), env: process.env });
    } catch {
      finish([]);
      return;
    }
    const lines = createLineSplitter((line) => {
      let json: unknown;
      try {
        json = JSON.parse(line);
      } catch {
        return;
      }
      const reply = InitializeReply.safeParse(json);
      if (!reply.success) return;
      finish(
        (reply.data.response.response.models ?? []).map((m) => ({
          id: m.value,
          label: m.value === "default" ? "Default" : m.displayName,
          description: m.description ?? null,
          more: m.overflow === true,
        })),
      );
    });
    child.stdout.on("data", (chunk: Buffer) => lines.push(chunk));
    child.stderr.on("data", () => {});
    child.on("error", () => finish([]));
    child.on("close", () => finish([]));
    child.stdin.on("error", () => {});
    child.stdin.write(INITIALIZE);
  });
}

/**
 * Asks once and keeps a good answer. A failed ask (signed out, offline, old CLI) isn't kept,
 * so the next status check tries again.
 */
export function cachedModels(list: () => Promise<AgentModel[]>): () => Promise<AgentModel[]> {
  let kept: Promise<AgentModel[]> | undefined;
  return () => {
    if (!kept) {
      kept = list().then((models) => {
        if (models.length === 0) kept = undefined;
        return models;
      });
    }
    return kept;
  };
}
