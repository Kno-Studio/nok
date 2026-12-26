import type { SubagentHandle, TurnInput } from "../types.ts";
import type { AppServer, AppServerPool } from "./app-server.ts";
import { createApprovalHandler } from "./approvals.ts";
import { createCodexNormalizer, subagentTitle } from "./normalize.ts";
import type { TurnInterruptParams } from "./protocol/index.ts";
import { Item, ItemNotification, TurnStarted } from "./schema.ts";

type StartSubagent = NonNullable<TurnInput["startSubagent"]>;
type Normalizer = ReturnType<typeof createCodexNormalizer>;

interface Owner {
  cwd: string;
  startSubagent: StartSubagent;
}

interface Run {
  handle: SubagentHandle;
  title: string;
  cwd: string;
  normalizer: Normalizer;
  turnId?: string;
  working: boolean;
  stopping: boolean;
}

/**
 * Follows the sub-agents Codex starts. Each is a Codex thread of its own on the same app-server,
 * and can go on, or be given more work, after the turn that started it has ended.
 */
export function createCodexSubagents(pool: AppServerPool) {
  // Both keyed by Codex thread id. A sub-agent is an owner too: it can start its own.
  const owners = new Map<string, Owner>();
  const runs = new Map<string, Run>();
  const watched = new WeakSet<AppServer>();

  function started(server: AppServer, params: unknown) {
    const note = ItemNotification.safeParse(params);
    const owner = note.success ? owners.get(note.data.threadId) : undefined;
    const item = note.success ? Item.safeParse(note.data.item) : undefined;
    if (!owner || !item?.success || item.data.type !== "subAgentActivity") return;
    const { id, kind, agentThreadId, agentPath, model } = item.data;
    if (kind !== "started" || runs.has(agentThreadId)) return;

    const title = subagentTitle(agentPath);
    const run: Run = {
      title,
      cwd: owner.cwd,
      normalizer: createCodexNormalizer({ threadId: agentThreadId, cwd: owner.cwd }),
      working: true,
      stopping: false,
      handle: owner.startSubagent({
        toolCallId: id,
        title,
        prompt: title,
        model: model ?? undefined,
        stop: () => {
          run.stopping = true;
          interrupt(server, agentThreadId, run);
        },
      }),
    };
    runs.set(agentThreadId, run);
    owners.set(agentThreadId, owner);
    pool.handle(
      agentThreadId,
      createApprovalHandler({
        requestApproval: run.handle.requestApproval,
        inputFor: (itemId) => run.normalizer.inputFor(itemId),
        // A sub-thread has no composer to say why in.
        steer: () => {},
      }),
    );
  }

  function interrupt(server: AppServer, threadId: string, { turnId }: Run) {
    if (!turnId) return;
    const params: TurnInterruptParams = { threadId, turnId };
    server.rpc.request("turn/interrupt", params).catch(() => {});
  }

  function turnStarted(server: AppServer, threadId: string, run: Run, params: unknown) {
    const turn = TurnStarted.safeParse(params);
    if (!turn.success) return;
    run.turnId = turn.data.turn.id;
    if (!run.working) {
      run.working = true;
      run.stopping = false;
      run.normalizer = createCodexNormalizer({ threadId, cwd: run.cwd });
      run.handle.begin(run.title);
    } else if (run.stopping) interrupt(server, threadId, run);
  }

  function watch(server: AppServer) {
    if (watched.has(server)) return;
    watched.add(server);
    server.rpc.onNotification((method, params) => {
      if (method === "item/started") started(server, params);
      const threadId = (params as { threadId?: unknown } | null)?.threadId;
      const run = typeof threadId === "string" ? runs.get(threadId) : undefined;
      if (!run) return;
      if (method === "turn/started") turnStarted(server, threadId as string, run, params);
      for (const event of run.normalizer.push(method, params)) {
        if (event.type === "done") {
          run.working = false;
          run.turnId = undefined;
        }
        run.handle.push(event);
      }
    });
    void server.exited.then((err) => {
      for (const run of runs.values()) {
        if (!run.working) continue;
        run.handle.push({ type: "error", message: err.message });
        run.handle.push({ type: "done", reason: "failed" });
      }
      runs.clear();
      owners.clear();
    });
  }

  return {
    /** Call before each turn: what the thread's agent starts from now on goes to `startSubagent`. */
    follow(server: AppServer, threadId: string, owner: Owner) {
      owners.set(threadId, owner);
      watch(server);
    },
  };
}
