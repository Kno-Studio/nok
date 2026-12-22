import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import type { SpawnClaude } from "../../src/adapters/claude/run-turn.ts";
import type { ClaudeProcess } from "../../src/adapters/claude/session.ts";

export interface FakeProcessOptions {
  /** Written to stdout in chunks of `chunkSize` bytes. */
  stdout?: string;
  chunkSize?: number;
  stderr?: string;
  exitCode?: number;
  /** Don't exit until told to, by a kill signal or the end of stdin. */
  hang?: boolean;
  /** Emit a spawn error instead of running (e.g. ENOENT). */
  spawnError?: NodeJS.ErrnoException;
}

export interface FakeSpawn extends SpawnClaude {
  calls: { command: string; args: string[]; cwd: string; stdin: string; signals: string[] }[];
}

/** A SpawnClaude that never starts a process: it plays back the given output. */
export function fakeSpawn(options: FakeProcessOptions = {}): FakeSpawn {
  const calls: FakeSpawn["calls"] = [];
  const spawn = ((command, args, { cwd }) => {
    const call = { command, args, cwd, stdin: "", signals: [] as string[] };
    calls.push(call);
    const emitter = new EventEmitter();
    const stdout = new PassThrough();
    const stderr = new PassThrough();
    const stdin = new PassThrough();
    stdin.on("data", (d) => {
      call.stdin += d;
    });

    const exit = (code: number | null) => {
      stdout.end();
      stderr.end();
      setImmediate(() => emitter.emit("close", code));
    };

    if (options.hang) stdin.on("end", () => exit(0));

    const proc = {
      stdout,
      stderr,
      stdin,
      on: emitter.on.bind(emitter),
      kill: (signal: string) => {
        call.signals.push(signal);
        if (options.hang) exit(null);
        return true;
      },
    } as unknown as ClaudeProcess;

    setImmediate(() => {
      if (options.spawnError) {
        emitter.emit("error", options.spawnError);
        return;
      }
      const text = options.stdout ?? "";
      const size = options.chunkSize ?? 64;
      for (let i = 0; i < text.length; i += size) stdout.write(text.slice(i, i + size));
      if (options.stderr) stderr.write(options.stderr);
      if (!options.hang) setImmediate(() => exit(options.exitCode ?? 0));
    });
    return proc;
  }) as FakeSpawn;
  spawn.calls = calls;
  return spawn;
}
