import { type ChildProcessWithoutNullStreams, spawn as nodeSpawn } from "node:child_process";
import { createRpcConnection, type RpcConnection } from "../../lib/json-rpc.ts";
import { createLineSplitter } from "../../lib/ndjson.ts";
import { DAEMON_VERSION } from "../../version.ts";
import { acpCopy } from "./copy.ts";
import type { AcpProfile } from "./profile.ts";

export type AcpChild = Pick<
  ChildProcessWithoutNullStreams,
  "stdout" | "stderr" | "stdin" | "kill" | "on"
>;

export type SpawnAcp = (
  command: string,
  args: string[],
  options: { cwd: string; env: NodeJS.ProcessEnv },
) => AcpChild;

export interface AcpProcess {
  rpc: RpcConnection;
  /** Settles with the reason once the process is gone. */
  exited: Promise<Error>;
  /** Lets the agent stop what it started and leave; makes it, if it doesn't. */
  close: () => void;
}

const MAX_STDERR = 8_000;

const defaultSpawn: SpawnAcp = (command, args, options) =>
  nodeSpawn(command, args, { ...options, stdio: ["pipe", "pipe", "pipe"] });

/** Runs the user's own CLI with its own sign-in; Nok never reads or passes credentials. */
export async function startAcp({
  profile,
  command = profile.command,
  cwd,
  env,
  spawn = defaultSpawn,
  killAfterMs = 5_000,
}: {
  profile: AcpProfile;
  command?: string;
  cwd: string;
  env?: Record<string, string>;
  spawn?: SpawnAcp;
  killAfterMs?: number;
}): Promise<AcpProcess> {
  const copy = acpCopy(profile.name);
  const child = spawn(command, profile.args, { cwd, env: { ...process.env, ...env } });
  const rpc = createRpcConnection((line) => child.stdin.write(line), { jsonrpc: "2.0" });

  let stderr = "";
  const lines = createLineSplitter((line) => rpc.receive(line));
  child.stdout.on("data", (chunk: Buffer) => lines.push(chunk));
  child.stderr.on("data", (chunk: Buffer) => {
    stderr = (stderr + chunk.toString()).slice(-MAX_STDERR);
  });
  child.stdin.on("error", () => {
    // The process exited; `close` says why.
  });

  let killTimer: ReturnType<typeof setTimeout> | undefined;
  const exited = new Promise<Error>((resolve) => {
    const gone = (err: Error) => {
      clearTimeout(killTimer);
      rpc.close(err);
      resolve(err);
    };
    child.on("error", (err: NodeJS.ErrnoException) =>
      gone(new Error(err.code === "ENOENT" ? copy.notInstalled : err.message)),
    );
    child.on("close", (code: number | null) => {
      lines.flush();
      gone(new Error(copy.stopped(code, stderr)));
    });
  });
  const close = () => {
    child.stdin.end();
    killTimer ??= setTimeout(() => child.kill("SIGTERM"), killAfterMs);
    killTimer.unref?.();
  };

  try {
    await rpc.request("initialize", {
      protocolVersion: 1,
      // Files and commands stay the agent's own business; Nok only shows and approves them.
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
      clientInfo: { name: "nok", version: DAEMON_VERSION },
    });
  } catch (err) {
    close();
    throw err;
  }
  return { rpc, exited, close };
}
