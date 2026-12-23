import { spawn as nodeSpawn } from "node:child_process";
import type { AgentEvent } from "@nok/contracts";
import type { McpHost } from "../../mcp/host.ts";
import type { TurnContext } from "../../mcp/types.ts";
import type { RunTurn, TurnInput } from "../types.ts";
import { registerApproveTool } from "./approval-tool.ts";
import { APPROVAL_ENV, buildClaudeArgs } from "./args.ts";
import { claudeCopy } from "./copy.ts";
import { writeMcpConfig } from "./mcp-config.ts";
import {
  type ClaudeProcess,
  type ClaudeSession,
  type ClaudeSettings,
  createClaudeSession,
} from "./session.ts";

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
  reportWithinMs?: number;
  mcp?: { host: McpHost; url: () => string; configDir?: string };
}

/** A Claude kept open between turns, for the commands it left running. */
interface Idle {
  session: ClaudeSession;
  tools: TurnInput["registerTools"];
  /** What it was started with and can't change. */
  startedWith: string;
}

export function pickModel(turnModel?: string, adapterModel?: string): string | undefined {
  const model = turnModel ?? adapterModel;
  return model && model !== "default" ? model : undefined;
}

const defaultSpawn: SpawnClaude = (command, args, options) =>
  nodeSpawn(command, args, { ...options, stdio: ["pipe", "pipe", "pipe"] });

async function* failed(message: string): AsyncIterable<AgentEvent> {
  yield { type: "error", message };
  yield { type: "done", reason: "failed" };
}

const fixedSettings = ({ repos, systemPrompt, env, permission }: TurnInput) =>
  JSON.stringify([repos.map((r) => r.path), systemPrompt, env, permission === "full_access"]);

/**
 * Runs turns with the user's own, unmodified `claude` CLI. Nok never reads or passes
 * credentials: the CLI uses whatever login the user set up.
 */
export function createClaudeAdapter({
  command = "claude",
  model: adapterModel,
  spawn = defaultSpawn,
  killAfterMs = 5_000,
  reportWithinMs,
  mcp,
}: ClaudeAdapterOptions): RunTurn {
  const idle = new Map<string, Idle>();

  const settingsOf = (input: TurnInput): ClaudeSettings => ({
    model: pickModel(input.model, adapterModel),
    effort: input.effort,
    permission: input.permission ?? "supervised",
  });

  function setUpMcp(ctx: TurnContext) {
    if (!mcp) return undefined;
    const registration = mcp.host.register(ctx);
    try {
      const config = writeMcpConfig({ url: mcp.url(), token: registration.token }, mcp.configDir);
      const dispose = () => {
        config.remove();
        registration.unregister();
      };
      return { configPath: config.path, dispose };
    } catch (err) {
      registration.unregister();
      throw err;
    }
  }

  function start(input: TurnInput): AsyncIterable<AgentEvent> {
    const { repos, resumeSessionId, branchAt, systemPrompt } = input;
    const [workdir, ...others] = repos;
    if (!workdir) return failed(claudeCopy.noRepos);

    const ctx: TurnContext = {
      repos,
      registerTools: (server) => {
        entry.tools?.(server);
        registerApproveTool(server, (request) => entry.session.approve(request));
      },
    };
    let turnMcp: ReturnType<typeof setUpMcp>;
    try {
      turnMcp = setUpMcp(ctx);
    } catch (err) {
      return failed(`Nok couldn't set up its tools: ${err instanceof Error ? err.message : err}`);
    }

    const settings = settingsOf(input);
    const args = buildClaudeArgs({
      ...settings,
      resumeSessionId,
      branchAt,
      addDirs: others.map((r) => r.path),
      appendSystemPrompt: systemPrompt,
      mcpConfigPath: turnMcp?.configPath,
    });
    const child = spawn(command, args, {
      cwd: workdir.path,
      env: { ...process.env, ...input.env, ...(turnMcp ? APPROVAL_ENV : {}) },
    });
    const session = createClaudeSession({
      child,
      cwd: workdir.path,
      settings,
      killAfterMs,
      reportWithinMs,
      onIdle: (id) => idle.set(id, entry),
      onClose: () => {
        turnMcp?.dispose();
        for (const [id, open] of idle) if (open === entry) idle.delete(id);
      },
    });
    const entry: Idle = { session, startedWith: fixedSettings(input), tools: input.registerTools };
    return session.ask(input);
  }

  async function* carryOn({ session, startedWith }: Idle, input: TurnInput) {
    if (startedWith === fixedSettings(input) && (await session.adapt(settingsOf(input)))) {
      yield* session.ask(input);
      return;
    }
    await session.close();
    yield* start(input);
  }

  return function runTurn(input) {
    const { resumeSessionId, branchAt } = input;
    const open = resumeSessionId && !branchAt ? idle.get(resumeSessionId) : undefined;
    return open ? carryOn(open, input) : start(input);
  };
}
