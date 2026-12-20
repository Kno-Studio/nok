import { randomUUID } from "node:crypto";
import { basename } from "node:path";
import type { TerminalInfo, TerminalPush } from "@nok/contracts";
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
  const terminals = new Map<
    string,
    { info: TerminalInfo; pty: Pty; ring: ReturnType<typeof createRing> }
  >();

  const find = (terminalId: string) => {
    const t = terminals.get(terminalId);
    if (!t) throw rpcError("not_found", "That terminal is closed.");
    return t;
  };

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
      };
      const ring = createRing(bufferSize);
      terminals.set(terminalId, { info, pty, ring });
      pty.onData((data) => {
        ring.push(data);
        broadcast({ kind: "terminal_output", terminalId, data });
      });
      pty.onExit(({ exitCode }) => {
        info.exited = true;
        info.exitCode = exitCode;
        broadcast({ kind: "terminal_exit", terminalId, exitCode });
      });
      return { ...info };
    },
    list: (): TerminalInfo[] => [...terminals.values()].map((t) => ({ ...t.info })),
    attach: (terminalId: string) => find(terminalId).ring.text(),
    input(terminalId: string, data: string) {
      const t = find(terminalId);
      if (!t.info.exited) t.pty.write(data);
    },
    resize(terminalId: string, cols: number, rows: number) {
      const t = find(terminalId);
      if (!t.info.exited) t.pty.resize(cols, rows);
    },
    close(terminalId: string) {
      const t = find(terminalId);
      terminals.delete(terminalId);
      if (!t.info.exited) t.pty.kill();
    },
    closeAll() {
      for (const id of [...terminals.keys()]) this.close(id);
    },
  };
}

export type Terminals = ReturnType<typeof createTerminals>;
