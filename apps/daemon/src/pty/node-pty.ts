import { spawn } from "node-pty";
import type { SpawnPty } from "./terminals.ts";

export const spawnNodePty: SpawnPty = (shell, args, { cwd, cols, rows, env }) =>
  spawn(shell, args, { name: "xterm-256color", cwd, cols, rows, env });
