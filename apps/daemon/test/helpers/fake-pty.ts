import type { Pty, SpawnPty } from "../../src/pty/terminals.ts";

export interface FakePty extends Pty {
  emit: (data: string) => void;
  exit: (code: number) => void;
  written: string[];
  process: string;
  size: [number, number];
  killed: boolean;
  shell: string;
  args: string[];
  cwd: string;
}

/** A pty that records what it's sent and emits whatever the test tells it to. */
export function fakeSpawner() {
  const spawned: FakePty[] = [];
  const spawn: SpawnPty = (shell, args, { cwd, cols, rows }) => {
    let onData: (d: string) => void = () => {};
    let onExit: (e: { exitCode: number }) => void = () => {};
    const pty: FakePty = {
      shell,
      args,
      cwd,
      written: [],
      process: shell,
      size: [cols, rows],
      killed: false,
      onData: (l) => {
        onData = l;
      },
      onExit: (l) => {
        onExit = l;
      },
      write: (d) => pty.written.push(d),
      resize: (c, r) => {
        pty.size = [c, r];
      },
      kill: () => {
        pty.killed = true;
      },
      emit: (d) => onData(d),
      exit: (code) => onExit({ exitCode: code }),
    };
    spawned.push(pty);
    return pty;
  };
  return { spawn, spawned };
}
