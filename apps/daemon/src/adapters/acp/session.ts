import type { McpHost } from "../../mcp/host.ts";
import { MCP_SERVER_NAME } from "../../mcp/host.ts";
import type { TurnContext } from "../../mcp/types.ts";
import type { TurnInput } from "../types.ts";
import { type AcpProcess, type SpawnAcp, startAcp } from "./process.ts";
import type { AcpProfile } from "./profile.ts";
import { Opened } from "./schema.ts";

export interface AcpSession extends AcpProcess {
  sessionId: string;
  busy: boolean;
  /** Commands still running after their turn. They live as long as the process does. */
  jobs: Set<string>;
  configure: (input: Pick<TurnInput, "model" | "permission">) => Promise<void>;
  /** Closes it once its turn is over, or now if it has none. */
  retire: () => void;
  /** Call when a turn ends or a job does: an idle process doesn't stay forever. */
  settle: () => void;
}

export interface AcpSessionOptions {
  profile: AcpProfile;
  command?: string;
  mcp?: { host: McpHost; url: () => string };
  spawn?: SpawnAcp;
  killAfterMs?: number;
  idleMs?: number;
}

/**
 * One process per session, kept between turns: the agent takes seconds to start, and its
 * servers stop with it. Its own process also gives each thread its own environment.
 */
export function createAcpSessions({
  profile,
  command,
  mcp,
  spawn,
  killAfterMs,
  idleMs = 15 * 60_000,
}: AcpSessionOptions) {
  const live = new Map<string, { session: AcpSession; ctx: TurnContext; key: string }>();
  const starting = new Set<AcpProcess>();

  /** What a running process can't change. */
  const keyOf = ({ repos, env }: TurnInput) => JSON.stringify([repos.map((r) => r.path), env]);

  async function open(input: TurnInput): Promise<{ session: AcpSession; fresh: boolean }> {
    const { resumeSessionId, repos } = input;
    const key = keyOf(input);
    const kept = resumeSessionId ? live.get(resumeSessionId) : undefined;
    if (kept && kept.key === key && !kept.session.busy) {
      kept.ctx.repos = repos;
      kept.ctx.registerTools = input.registerTools;
      kept.session.busy = true;
      return { session: kept.session, fresh: false };
    }
    if (kept) {
      kept.session.close();
      await kept.session.exited;
    }

    const cwd = repos[0]?.path ?? "";
    const proc = await startAcp({ profile, command, cwd, env: input.env, spawn, killAfterMs });
    starting.add(proc);
    const ctx: TurnContext = { repos, registerTools: input.registerTools };
    const registration = mcp?.host.register(ctx);
    void proc.exited.then(() => registration?.unregister());
    const params = {
      cwd,
      additionalDirectories: repos.slice(1).map((r) => r.path),
      mcpServers:
        mcp && registration
          ? [
              {
                type: "http",
                name: MCP_SERVER_NAME,
                url: mcp.url(),
                headers: [{ name: "Authorization", value: `Bearer ${registration.token}` }],
              },
            ]
          : [],
      ...(input.systemPrompt && { _meta: profile.sessionMeta?.(input.systemPrompt) }),
    };
    try {
      const opened = Opened.parse(
        resumeSessionId
          ? await proc.rpc.request("session/resume", { ...params, sessionId: resumeSessionId })
          : await proc.rpc.request("session/new", params),
      );
      const sessionId = resumeSessionId ?? opened.sessionId;
      if (!sessionId) throw new Error(`${profile.name} didn't open a session.`);
      const session = build(proc, sessionId, opened);
      live.set(sessionId, { session, ctx, key });
      void proc.exited.then(() => {
        if (live.get(sessionId)?.session === session) live.delete(sessionId);
      });
      return { session, fresh: !resumeSessionId };
    } catch (err) {
      proc.close();
      throw err;
    } finally {
      starting.delete(proc);
    }
  }

  function build(proc: AcpProcess, sessionId: string, opened: Opened): AcpSession {
    const ownModel = opened.models?.currentModelId;
    const modes = opened.modes?.availableModes.map((m) => m.id) ?? [];
    let model = ownModel;
    let mode = opened.modes?.currentModeId;
    let retired = false;
    let idle: ReturnType<typeof setTimeout> | undefined;
    void proc.exited.then(() => clearTimeout(idle));

    const session: AcpSession = {
      ...proc,
      sessionId,
      busy: true,
      jobs: new Set(),
      async configure({ model: asked, permission = "supervised" }) {
        clearTimeout(idle);
        const nextModel = asked && asked !== "default" ? asked : ownModel;
        if (nextModel && nextModel !== model) {
          await proc.rpc.request("session/set_model", { sessionId, modelId: nextModel });
          model = nextModel;
        }
        const nextMode = profile.modes[permission];
        // Never run in a looser mode than the user picked.
        if (!modes.includes(nextMode)) {
          throw new Error(`This version of ${profile.name} has no ${nextMode} mode. Update it.`);
        }
        if (nextMode !== mode) {
          await proc.rpc.request("session/set_mode", { sessionId, modeId: nextMode });
          mode = nextMode;
        }
      },
      retire() {
        retired = true;
        if (!session.busy) proc.close();
      },
      settle() {
        clearTimeout(idle);
        if (session.busy) return;
        if (retired) proc.close();
        else if (session.jobs.size === 0) {
          idle = setTimeout(proc.close, idleMs);
          idle.unref?.();
        }
      },
    };
    return session;
  }

  return {
    open,
    close() {
      for (const proc of starting) proc.close();
      for (const { session } of live.values()) session.close();
    },
  };
}

export type AcpSessions = ReturnType<typeof createAcpSessions>;
