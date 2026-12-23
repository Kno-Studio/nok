import { type ChildProcessWithoutNullStreams, spawn as nodeSpawn } from "node:child_process";
import { PRODUCT_NAME } from "@nok/contracts";
import {
  createRpcConnection,
  type RequestHandler,
  type RpcConnection,
  rpcFailure,
} from "../../lib/json-rpc.ts";
import { createLineSplitter } from "../../lib/ndjson.ts";
import { DAEMON_VERSION } from "../../version.ts";
import { codexCopy } from "./copy.ts";
import type { InitializeParams } from "./protocol/index.ts";

export type CodexProcess = Pick<
  ChildProcessWithoutNullStreams,
  "stdout" | "stderr" | "stdin" | "kill" | "on"
>;

export type SpawnCodex = (
  command: string,
  args: string[],
  options: { env: NodeJS.ProcessEnv },
) => CodexProcess;

export interface AppServer {
  rpc: RpcConnection;
  /** Settles with the reason once the process is gone. */
  exited: Promise<Error>;
}

export interface AppServerPool {
  /** The running app-server, started (and initialised) on first use or after it exits. */
  connect: () => Promise<AppServer>;
  /** Routes the server's requests for one Codex thread (approvals) to `handler`. */
  handle: (threadId: string, handler: RequestHandler) => () => void;
  close: () => void;
}

export interface AppServerOptions {
  command?: string;
  spawn?: SpawnCodex;
}

const MAX_STDERR = 8_000;

const defaultSpawn: SpawnCodex = (command, args, options) =>
  nodeSpawn(command, args, { ...options, stdio: ["pipe", "pipe", "pipe"] });

const threadOf = (params: unknown) =>
  typeof (params as { threadId?: unknown })?.threadId === "string"
    ? (params as { threadId: string }).threadId
    : undefined;

/**
 * One long-lived `codex app-server` per daemon. It runs the user's own Codex with its own
 * sign-in; Nok never reads or passes credentials.
 */
export function createAppServerPool({
  command = "codex",
  spawn = defaultSpawn,
}: AppServerOptions = {}): AppServerPool {
  let current: Promise<AppServer> | undefined;
  let child: CodexProcess | undefined;
  const handlers = new Map<string, RequestHandler>();

  async function start(): Promise<AppServer> {
    const proc = spawn(command, ["app-server"], { env: process.env });
    child = proc;
    const rpc = createRpcConnection((line) => proc.stdin.write(line));
    rpc.setRequestHandler((method, params) => {
      const handler = handlers.get(threadOf(params) ?? "");
      if (!handler) return Promise.reject(rpcFailure(`No turn is waiting on ${method}.`, -32601));
      return handler(method, params);
    });

    let stderr = "";
    const lines = createLineSplitter((line) => rpc.receive(line));
    proc.stdout.on("data", (chunk: Buffer) => lines.push(chunk));
    proc.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < MAX_STDERR) stderr += chunk.toString();
    });
    proc.stdin.on("error", () => {
      // The process exited; `close` says why.
    });

    const exited = new Promise<Error>((resolve) => {
      const gone = (err: Error) => {
        rpc.close(err);
        if (child === proc) {
          child = undefined;
          current = undefined;
        }
        resolve(err);
      };
      proc.on("error", (err: NodeJS.ErrnoException) =>
        gone(new Error(err.code === "ENOENT" ? codexCopy.notInstalled : err.message)),
      );
      proc.on("close", (code: number | null) => {
        lines.flush();
        gone(new Error(codexCopy.crashed(code, stderr)));
      });
    });

    const params: InitializeParams = {
      clientInfo: { name: "nok", title: PRODUCT_NAME, version: DAEMON_VERSION },
      // Background jobs can only be stopped through the experimental API.
      capabilities: { experimentalApi: true, requestAttestation: false },
    };
    await Promise.race([
      rpc.request("initialize", params),
      exited.then((err) => Promise.reject(err)),
    ]);
    rpc.notify("initialized");
    return { rpc, exited };
  }

  return {
    connect() {
      if (!current) {
        const starting = start();
        current = starting;
        starting.catch(() => {
          if (current === starting) current = undefined;
        });
      }
      return current;
    },
    handle(threadId, handler) {
      handlers.set(threadId, handler);
      return () => {
        if (handlers.get(threadId) === handler) handlers.delete(threadId);
      };
    },
    close() {
      child?.kill("SIGTERM");
    },
  };
}
