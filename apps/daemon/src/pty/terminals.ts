import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { basename } from "node:path";
import type { AgentId, TerminalInfo, TerminalPush, TerminalReport } from "@nok/contracts";
import type { BackgroundJob, JobHandle } from "../adapters/types.ts";
import { rpcError } from "../rpc-error.ts";
import { createRing } from "./ring.ts";
import { readScreen } from "./screen.ts";
import { readShellPath, widenPath } from "./shell-path.ts";
import { isIdle, type RunnableShell, runInShell } from "./shell-run.ts";

/** The slice of node-pty Nok uses, so tests can swap in a fake. */
export interface Pty {
  onData: (listener: (data: string) => void) => unknown;
  onExit: (listener: (e: { exitCode: number }) => void) => unknown;
  write: (data: string) => void;
  /** The name of the program in front. */
  readonly process: string;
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
  /** Tells every client, when it wasn't one of them that asked for the shell. */
  announce?: boolean;
}

export interface OpenJob extends BackgroundJob {
  spaceId: string;
  threadId: string;
  agent: AgentId;
}

interface Entry {
  /** A command Nok suggested belongs to no space. */
  info: Omit<TerminalInfo, "spaceId"> & { spaceId: string | null };
  ring: ReturnType<typeof createRing>;
  size: { cols: number; rows: number };
  lastOutput: number;
  /** Absent for a background job, which the agent runs. */
  pty?: Pty;
  stop?: () => void;
  listeners: Set<(data: string) => void>;
  /** Nok is about to type in it, or waits for what it typed. */
  claimed?: boolean;
}

/** Enough to see what went wrong, without filling up the agent's memory. */
const REPORT = { lines: 200, characters: 16_000 };
const BUFFER = 256 * 1024;
/** A job writes to a pipe, so its lines only need room. */
const JOB_SIZE = { cols: 400, rows: 30 };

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

  const runnable = (entry: Entry): RunnableShell => ({
    process: () => entry.pty?.process ?? "",
    write: (data) => entry.pty?.write(data),
    recent: () => entry.ring.text(),
    quietFor: () => Date.now() - entry.lastOutput,
    onData(listener) {
      entry.listeners.add(listener);
      return () => entry.listeners.delete(listener);
    },
    state() {
      if (!terminals.has(entry.info.terminalId)) return "closed";
      return entry.info.exited ? "ended" : "open";
    },
  });

  function track(fields: Omit<Entry, "listeners">): JobHandle {
    const entry: Entry = { ...fields, listeners: new Set() };
    const { info, ring } = entry;
    const { terminalId } = info;
    terminals.set(terminalId, entry);
    return {
      output(data) {
        ring.push(data);
        entry.lastOutput = Date.now();
        for (const listener of entry.listeners) listener(data);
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
    open({ spaceId, threadId, cwd, cols, rows, announce }: OpenTerminal): TerminalInfo {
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
      const handle = track({
        info,
        pty,
        ring: createRing(bufferSize),
        size: { cols, rows },
        lastOutput: Date.now(),
      });
      pty.onData(handle.output);
      pty.onExit(({ exitCode }) => handle.exit(exitCode));
      if (announce) broadcast({ kind: "terminal_opened", terminalId, terminal: { ...info } });
      return { ...info };
    },
    /** Null when the terminal was closed before there was anything to tell. */
    exec({ command, ...at }: OpenTerminal & { command: string }): {
      terminal: TerminalInfo;
      report: Promise<TerminalReport | null>;
    } {
      const free = [...terminals.values()].findLast(
        (t) => t.info.threadId === at.threadId && t.pty && !t.claimed && isIdle(runnable(t), shell),
      );
      const { terminalId } = free ? free.info : this.open({ ...at, announce: true });
      const entry = find(terminalId);
      entry.claimed = true;
      const run = runInShell(runnable(entry), shell, command).finally(() => {
        entry.claimed = false;
      });
      const report = run.then(async (ran) => {
        if (!ran) return null;
        const shown = await readScreen(
          { data: ran.data, ...entry.size, piped: false },
          REPORT.lines,
        );
        const output = shown.slice(-REPORT.characters);
        return { command, output, state: ran.state };
      });
      return { terminal: { ...entry.info, spaceId: at.spaceId }, report };
    },
    /** Once it's done, agents it installed can be found without starting Nok again. */
    run({ command, cols, rows }: { command: string; cols: number; rows: number }) {
      const terminalId = randomUUID();
      const cwd = homedir();
      const pty = spawn(shell, ["-ilc", command], { cwd, cols, rows, env: cleanEnv(env) });
      const handle = track({
        info: {
          terminalId,
          spaceId: null,
          threadId: null,
          title: command,
          cwd,
          exitCode: null,
          exited: false,
          job: null,
        },
        pty,
        ring: createRing(bufferSize),
        size: { cols, rows },
        lastOutput: Date.now(),
      });
      pty.onData(handle.output);
      pty.onExit(async ({ exitCode }) => {
        env.PATH = widenPath(env.PATH, await readShellPath(spawn, shell, cleanEnv(env)));
        handle.exit(exitCode);
      });
      return { terminalId };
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
      const handle = track({
        info,
        stop,
        ring: createRing(bufferSize),
        size: JOB_SIZE,
        lastOutput: Date.now(),
      });
      broadcast({ kind: "terminal_opened", terminalId, terminal: { ...info } });
      return handle;
    },
    list: (): TerminalInfo[] =>
      [...terminals.values()].flatMap(({ info: { spaceId, ...info } }) =>
        spaceId === null ? [] : [{ ...info, spaceId }],
      ),
    attach: (terminalId: string) => find(terminalId).ring.text(),
    /** What it shows, as plain text. */
    screen(terminalId: string, lines: number): Promise<string> {
      const { ring, size, info } = find(terminalId);
      return readScreen({ data: ring.text(), ...size, piped: info.job !== null }, lines);
    },
    /** How long since it last printed something, in milliseconds. */
    quietFor: (terminalId: string) => Date.now() - find(terminalId).lastOutput,
    input(terminalId: string, data: string) {
      const t = find(terminalId);
      if (!t.info.exited) t.pty?.write(data);
    },
    resize(terminalId: string, cols: number, rows: number) {
      const t = find(terminalId);
      if (t.info.exited) return;
      t.size = { cols, rows };
      t.pty?.resize(cols, rows);
    },
    stop(terminalId: string) {
      const { info, stop } = find(terminalId);
      if (!stop) throw rpcError("bad_request", "This one can't be stopped from here.");
      if (!info.exited) stop();
    },
    /** Ends what runs in it too, so nothing goes on out of sight. */
    close(terminalId: string) {
      const { info, pty, stop } = find(terminalId);
      terminals.delete(terminalId);
      if (info.exited) return;
      if (pty) pty.kill();
      else stop?.();
    },
    closeThread(threadId: string) {
      for (const [id, { info }] of terminals) if (info.threadId === threadId) this.close(id);
    },
    closeAll() {
      for (const id of [...terminals.keys()]) this.close(id);
    },
  };
}

export type Terminals = ReturnType<typeof createTerminals>;
