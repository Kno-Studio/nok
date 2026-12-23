import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import type { SpawnClaude } from "../../src/adapters/claude/run-turn.ts";
import type { ClaudeProcess } from "../../src/adapters/claude/session.ts";

interface Sent {
  type: string;
  request_id?: string;
  request?: { subtype: string; [key: string]: unknown };
  message?: { content: unknown };
}

/** A Claude that stays open: the test says what it prints, and sees what it's sent. */
export function liveClaude({ refuses = [] as string[] } = {}) {
  const processes: {
    args: string[];
    sent: Sent[];
    signals: string[];
    closed: boolean;
    print: (...lines: object[]) => void;
  }[] = [];
  const spawn: SpawnClaude = (_command, args) => {
    const emitter = new EventEmitter();
    const stdout = new PassThrough();
    const stdin = new PassThrough();
    const print = (...lines: object[]) => {
      for (const line of lines) stdout.write(`${JSON.stringify(line)}\n`);
    };
    const process = { args, sent: [] as Sent[], signals: [] as string[], closed: false, print };
    processes.push(process);
    const exit = () => {
      if (process.closed) return;
      process.closed = true;
      stdout.end();
      setImmediate(() => emitter.emit("close", 0));
    };
    stdin.on("data", (data) => {
      for (const line of String(data).split("\n").filter(Boolean)) {
        const sent = JSON.parse(line) as Sent;
        process.sent.push(sent);
        if (sent.type !== "control_request") continue;
        const subtype = refuses.includes(sent.request?.subtype ?? "") ? "error" : "success";
        print({ type: "control_response", response: { subtype, request_id: sent.request_id } });
      }
    });
    stdin.on("end", exit);
    return {
      stdout,
      stdin,
      stderr: new PassThrough(),
      on: emitter.on.bind(emitter),
      kill: (signal: string) => {
        process.signals.push(signal);
        exit();
        return true;
      },
    } as unknown as ClaudeProcess;
  };
  return { spawn, processes };
}

const session_id = "sess-1";

export const claudeSays = {
  init: { type: "system", subtype: "init", session_id },
  text: (text: string) => ({
    type: "assistant",
    uuid: `u-${text}`,
    message: { id: `m-${text}`, content: [{ type: "text", text }] },
  }),
  tasks: (...tasks: { task_id: string; task_type: string }[]) => ({
    type: "system",
    subtype: "background_tasks_changed",
    tasks,
  }),
  result: { type: "result", subtype: "success", is_error: false, result: "" },
  /** Ends a turn it started by itself. */
  report: {
    type: "result",
    subtype: "success",
    is_error: false,
    result: "",
    origin: { kind: "task-notification" },
  },
};

export const SERVER = { task_id: "server", task_type: "local_bash" };
export const AGENT = { task_id: "agent", task_type: "local_agent" };
