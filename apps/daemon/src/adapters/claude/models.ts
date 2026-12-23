import { spawn as nodeSpawn } from "node:child_process";
import { tmpdir } from "node:os";
import type { AgentModel } from "@nok/contracts";
import { z } from "zod";
import { createLineSplitter } from "../../lib/ndjson.ts";
import type { SpawnClaude } from "./run-turn.ts";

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

const MAX_AGE_MS = 10 * 60 * 1000;

/**
 * Keeps an agent's model list for a while, and asks again at once when its CLI changes version.
 * A failed refresh keeps the list it had.
 */
export function cachedModels(
  list: () => Promise<AgentModel[]>,
  { maxAgeMs = MAX_AGE_MS, now = Date.now }: { maxAgeMs?: number; now?: () => number } = {},
): (version: string) => Promise<AgentModel[]> {
  interface Kept {
    version: string;
    at: number;
    models: Promise<AgentModel[]>;
  }
  let kept: Kept | undefined;
  return (version) => {
    if (kept?.version === version && now() - kept.at < maxAgeMs) return kept.models;
    const before = kept?.version === version ? kept : undefined;
    const entry: Kept = {
      version,
      at: now(),
      models: list().then((models) => {
        if (models.length > 0) return models;
        if (kept === entry) kept = before;
        return before?.models ?? models;
      }),
    };
    kept = entry;
    return entry.models;
  };
}
