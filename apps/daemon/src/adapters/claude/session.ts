import type { ChildProcessWithoutNullStreams } from "node:child_process";
import type { AgentEvent } from "@nok/contracts";
import { type AsyncQueue, createAsyncQueue } from "../../lib/async-queue.ts";
import { createLineSplitter } from "../../lib/ndjson.ts";
import type { TurnInput } from "../types.ts";
import { CLAUDE_MODES } from "./args.ts";
import { createClaudeControl } from "./control.ts";
import { claudeCopy } from "./copy.ts";
import { claudeMessage } from "./input.ts";
import { createClaudeJobs } from "./jobs.ts";
import { createClaudeNormalizer } from "./normalize.ts";
import { TaskReport } from "./stream-schema.ts";
import { createClaudeSubagents } from "./subagents.ts";

export type ClaudeProcess = Pick<
  ChildProcessWithoutNullStreams,
  "stdout" | "stderr" | "stdin" | "kill" | "on"
>;

type Done = Extract<AgentEvent, { type: "done" }>;

interface Turn {
  events: AsyncQueue<AgentEvent>;
  /** Claude has answered what started the turn, so its next "done" can end it. */
  answered: boolean;
  last?: Done;
  interrupted: boolean;
}

/** What can change between turns without starting Claude again. */
export interface ClaudeSettings {
  model?: string;
  effort?: string;
  permission: NonNullable<TurnInput["permission"]>;
}

export interface ClaudeSessionOptions {
  child: ClaudeProcess;
  cwd: string;
  settings: ClaudeSettings;
  /** How long an interrupted Claude has to stop by itself. */
  killAfterMs: number;
  /** How long after its last job ends Claude has to start reporting on it. */
  reportWithinMs?: number;
  onIdle: (sessionId: string) => void;
  onClose: () => void;
}

const MAX_STDERR = 8_000;
const EXIT_MS = 30_000;

const parse = (line: string): unknown => {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
};

/**
 * One Claude process. It ends with its turn, unless commands it left running need it: then it
 * waits for the next message, and starts a turn of its own to report on one that ended.
 */
export function createClaudeSession({
  child,
  cwd,
  settings,
  killAfterMs,
  reportWithinMs = 1_500,
  onIdle,
  onClose,
}: ClaudeSessionOptions) {
  const normalizer = createClaudeNormalizer();
  const send = (message: object) => {
    if (!closing) child.stdin.write(`${JSON.stringify(message)}\n`);
  };
  const control = createClaudeControl(send);
  const stopTask = (id: string) => void control.request({ subtype: "stop_task", task_id: id });

  let input: TurnInput | undefined;
  let turn: Turn | undefined;
  /** The finished turn whose events end once the process has. */
  let leaving: AsyncQueue<AgentEvent> | undefined;
  let sessionId: string | undefined;
  let closing = false;
  let stderr = "";
  let killTimer: ReturnType<typeof setTimeout> | undefined;
  let quietTimer: ReturnType<typeof setTimeout> | undefined;

  const jobs = createClaudeJobs({ cwd, startJob: (job) => input?.startJob?.(job), stopTask });
  const subagents = createClaudeSubagents((subagent) => input?.startSubagent?.(subagent));

  function begin(answered: boolean): Turn {
    clearTimeout(quietTimer);
    turn = { events: createAsyncQueue(), answered, interrupted: false };
    return turn;
  }

  const gone = Promise.withResolvers<void>();

  /** Resolves once Claude, and whatever it ran, is gone. */
  function close(): Promise<void> {
    if (closing) return gone.promise;
    closing = true;
    child.stdin.end();
    clearTimeout(killTimer);
    killTimer = setTimeout(() => child.kill("SIGTERM"), EXIT_MS);
    return gone.promise;
  }

  function endTurn(done: Done) {
    if (!turn) return;
    const { events, interrupted } = turn;
    turn = undefined;
    clearTimeout(killTimer);
    events.push(interrupted ? { type: "done", reason: "interrupted" } : done);
    if (!closing && jobs.commands() > 0 && input?.onContinue && sessionId) {
      events.end();
      onIdle(sessionId);
    } else {
      leaving = events;
      void close();
    }
  }

  function interrupt() {
    if (!turn || turn.interrupted) return;
    turn.interrupted = true;
    jobs.stopAgents();
    void control.request({ subtype: "interrupt" });
    killTimer = setTimeout(() => child.kill("SIGTERM"), killAfterMs);
  }

  function continueAlone(id: string) {
    const { events } = begin(true);
    if (!input?.onContinue?.({ sessionId: id, events, interrupt })) interrupt();
  }

  /** Sub-agents hold a turn open, and so do commands when nobody would hear Claude's report. */
  const isWaiting = () =>
    jobs.agents() > 0 || (jobs.commands() > 0 && input?.onContinue === undefined);

  function onQuiet() {
    if (turn?.last && turn.answered && !isWaiting()) endTurn(turn.last);
    else if (!turn && jobs.commands() === 0) void close();
  }

  function onEvent(event: AgentEvent, data: unknown) {
    if (event.type === "session_started") {
      clearTimeout(quietTimer);
      sessionId = event.sessionId;
      if (!turn && !closing) continueAlone(sessionId);
      if (turn) turn.last = undefined;
    }
    if (!turn) return;
    if (event.type !== "done") {
      // Being stopped isn't an error.
      if (!turn.interrupted || event.type !== "error") turn.events.push(event);
      return;
    }
    // A resumed session can first report on a job that was stopped before this message.
    if (!TaskReport.safeParse(data).success) turn.answered = true;
    turn.last = event;
    if (turn.interrupted || (turn.answered && !isWaiting())) endTurn(event);
  }

  const lines = createLineSplitter((line) => {
    const data = parse(line);
    if (control.push(data)) return;
    const before = jobs.agents() + jobs.commands();
    jobs.push(data);
    if (jobs.agents() + jobs.commands() < before) {
      clearTimeout(quietTimer);
      quietTimer = setTimeout(onQuiet, reportWithinMs);
    }
    if (subagents.push(data)) return;
    for (const event of normalizer.pushMessage(data)) onEvent(event, data);
  });

  function exited(events: AgentEvent[]) {
    clearTimeout(killTimer);
    clearTimeout(quietTimer);
    closing = true;
    lines.flush();
    control.close();
    jobs.close();
    subagents.close();
    const { interrupted, answered, last } = turn ?? {};
    const end: AgentEvent[] = interrupted
      ? [{ type: "done", reason: "interrupted" }]
      : answered && last
        ? [last]
        : [...events, { type: "done", reason: "failed" }];
    for (const event of end) turn?.events.push(event);
    turn?.events.end();
    leaving?.end();
    turn = undefined;
    onClose();
    gone.resolve();
  }

  child.stdout.on("data", (chunk: Buffer) => lines.push(chunk));
  child.stderr.on("data", (chunk: Buffer) => {
    if (stderr.length < MAX_STDERR) stderr += chunk.toString();
  });
  child.stdin.on("error", () => {
    // The process exited before reading stdin; `close` reports why.
  });
  child.on("error", (err: NodeJS.ErrnoException) => {
    const message = err.code === "ENOENT" ? claudeCopy.notInstalled : err.message;
    exited([{ type: "error", message }]);
  });
  child.on("close", (code: number | null) =>
    exited([{ type: "error", message: claudeCopy.crashed(code, stderr) }]),
  );

  return {
    close,
    /** Asks Claude to go on with other settings. False when it can't. */
    async adapt(next: ClaudeSettings): Promise<boolean> {
      const { model, effort, permission } = next;
      if (model !== settings.model && !(await control.request({ subtype: "set_model", model }))) {
        return false;
      }
      const flags = { effortLevel: effort ?? null };
      if (
        effort !== settings.effort &&
        !(await control.request({ subtype: "apply_flag_settings", settings: flags }))
      ) {
        return false;
      }
      const mode = CLAUDE_MODES[permission];
      if (
        permission !== settings.permission &&
        !(await control.request({ subtype: "set_permission_mode", mode }))
      ) {
        return false;
      }
      settings = next;
      return true;
    },
    ask(next: TurnInput): AsyncIterable<AgentEvent> {
      input = next;
      const started = begin(false);
      const stop = () => {
        if (turn === started) interrupt();
      };
      next.signal?.addEventListener("abort", stop, { once: true });
      claudeMessage(next.prompt, next.images ?? []).then(
        (message) => {
          if (turn !== started) return;
          // Stopped before Claude heard of it.
          if (next.signal?.aborted) endTurn({ type: "done", reason: "interrupted" });
          else send(message);
        },
        () => {
          started.events.push({ type: "error", message: claudeCopy.imageMissing });
          if (turn === started) endTurn({ type: "done", reason: "failed" });
        },
      );
      return started.events;
    },
    /** Who answers a request: the sub-agent whose tool call it is, or the current turn. */
    approve: ((request) =>
      (subagents.approver(request) ?? input?.requestApproval)?.(request) ??
      Promise.resolve({
        allow: false,
        message: "Nobody can approve actions in this run.",
      })) satisfies NonNullable<TurnInput["requestApproval"]>,
  };
}

export type ClaudeSession = ReturnType<typeof createClaudeSession>;
