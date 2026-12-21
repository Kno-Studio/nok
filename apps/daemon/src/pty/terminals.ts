import { randomUUID } from "node:crypto";
import { basename } from "node:path";
import type { AgentId, TerminalInfo, TerminalPush } from "@nok/contracts";
import type { BackgroundJob, JobHandle } from "../adapters/types.ts";
import { rpcError } from "../rpc-error.ts";
import { createRing } from "./ring.ts";

/** The slice of node-pty Nok uses, so tests can swap in a fake. */
export interface Pty {
  onData: (listener: (data: string) => void) => unknown;
  onExit: (listener: (e: { exitCode: number }) => void) => unknown;
  write: (data: string) => void;
  resize: (cols: number, rows: number) => void;
  kill: () => void;
}

export type SpawnPty = (
  shell: string,
  args: string[],
  options: { cwd: string; cols: number; rows: number; env: Record<string, string> },
) => Pty;

export interface TerminalOptions {
  spawn: SpawnPty;
  broadcast: (msg: TerminalPush) => void;
  shell?: string;
  env?: NodeJS.ProcessEnv;
  bufferSize?: number;
}

export interface OpenTerminal {
  spaceId: string;
  threadId: string | null;
  cwd: string;
  cols: number;
  rows: number;
}

export interface OpenJob extends BackgroundJob {
  spaceId: string;
  threadId: string;
  agent: AgentId;
}

interface Entry {
  info: TerminalInfo;
  ring: ReturnType<typeof createRing>;
  /** Absent for a background job, which the agent runs. */
  pty?: Pty;
  stop?: () => void;
}

const BUFFER = 256 * 1024;

function cleanEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(env)) if (v !== undefined) out[k] = v;
  out.TERM = "xterm-256color";
  out.COLORTERM = "truecolor";
  return out;
}

export function createTerminals({
  spawn,
  broadcast,
  shell = process.env.SHELL || "/bin/zsh",
  env = process.env,
  bufferSize = BUFFER,
}: TerminalOptions) {
  const terminals = new Map<string, Entry>();

  const find = (terminalId: string) => {
    const t = terminals.get(terminalId);
    if (!t) throw rpcError("not_found", "That terminal is closed.");
    return t;
  };

  function track(entry: Entry): JobHandle {
    const { info, ring } = entry;
    const { terminalId } = info;
    terminals.set(terminalId, entry);
    return {
      output(data) {
        ring.push(data);
        if (terminals.has(terminalId)) broadcast({ kind: "terminal_output", terminalId, data });
      },
      exit(exitCode) {
        if (info.exited) return;
        info.exited = true;
        info.exitCode = exitCode;
        if (terminals.has(terminalId)) broadcast({ kind: "terminal_exit", terminalId, exitCode });
      },
    };
  }

  return {
    open({ spaceId, threadId, cwd, cols, rows }: OpenTerminal): TerminalInfo {
      const terminalId = randomUUID();
      const pty = spawn(shell, ["-l"], { cwd, cols, rows, env: cleanEnv(env) });
      const info: TerminalInfo = {
        terminalId,
        spaceId,
        threadId,
        title: basename(cwd),
        cwd,
        exitCode: null,
        exited: false,
        job: null,
      };
      const handle = track({ info, pty, ring: createRing(bufferSize) });
      pty.onData(handle.output);
      pty.onExit(({ exitCode }) => handle.exit(exitCode));
      return { ...info };
    },
    openJob({ spaceId, threadId, agent, command, cwd, stop }: OpenJob): JobHandle {
      const terminalId = randomUUID();
      const info: TerminalInfo = {
        terminalId,
        spaceId,
        threadId,
        title: command,
        cwd,
        exitCode: null,
        exited: false,
        job: { agent, canStop: stop !== undefined },
      };
      const handle = track({ info, stop, ring: createRing(bufferSize) });
      broadcast({ kind: "terminal_opened", terminalId, terminal: { ...info } });
      return handle;
    },
    list: (): TerminalInfo[] => [...terminals.values()].map((t) => ({ ...t.info })),
    attach: (terminalId: string) => find(terminalId).ring.text(),
    input(terminalId: string, data: string) {
      const t = find(terminalId);
      if (!t.info.exited) t.pty?.write(data);
    },
    resize(terminalId: string, cols: number, rows: number) {
      const t = find(terminalId);
      if (!t.info.exited) t.pty?.resize(cols, rows);
    },
    stop(terminalId: string) {
      const { info, stop } = find(terminalId);
      if (!stop) throw rpcError("bad_request", "This one can't be stopped from here.");
      if (!info.exited) stop();
    },
    close(terminalId: string) {
      const t = find(terminalId);
      terminals.delete(terminalId);
      if (!t.info.exited) t.pty?.kill();
    },
    closeAll() {
      for (const id of [...terminals.keys()]) this.close(id);
    },
  };
}

export type Terminals = ReturnType<typeof createTerminals>;
