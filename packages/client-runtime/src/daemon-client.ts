import {
  type BrowserPush,
  type ClientRequest,
  type Profile,
  type RpcInput,
  type RpcMethod,
  type RpcResult,
  rpcMethods,
  ServerMessage,
  type Space,
  type TerminalPush,
  type ThreadPush,
} from "@nok/contracts";

export type DaemonStatus = "connecting" | "connected" | "offline";

export interface DaemonClient {
  request: <M extends RpcMethod>(method: M, params: RpcInput<M>) => Promise<RpcResult<M>>;
  close: () => void;
}

export interface DaemonClientOptions {
  onStatus: (status: DaemonStatus) => void;
  onPush: (msg: ThreadPush) => void;
  onSpaces?: (spaces: Space[]) => void;
  onProfiles?: (profiles: Profile[]) => void;
  onTerminal?: (msg: TerminalPush) => void;
  onBrowser?: (msg: BrowserPush) => void;
  onConnect?: (client: DaemonClient) => void;
  url: string;
  /** The daemon's per-launch token; sent as `?token=`. */
  token?: string;
}

const MAX_BACKOFF_MS = 5000;

export function withToken(url: string, token: string | undefined): string {
  if (!token) return url;
  const u = new URL(url);
  u.searchParams.set("token", token);
  return u.toString();
}

export interface DaemonRequestError extends Error {
  code: string;
}

function requestError(code: string, message: string): DaemonRequestError {
  return Object.assign(new Error(message), { code });
}

export function connectDaemon({
  onStatus,
  onPush,
  onSpaces,
  onProfiles,
  onTerminal,
  onBrowser,
  onConnect,
  url,
  token,
}: DaemonClientOptions): DaemonClient {
  let socket: WebSocket | undefined;
  let attempt = 0;
  let nextId = 1;
  let closed = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  const pending = new Map<
    string,
    { method: RpcMethod; resolve: (v: unknown) => void; reject: (e: Error) => void }
  >();

  const failPending = (reason: string) => {
    for (const p of pending.values()) p.reject(requestError("offline", reason));
    pending.clear();
  };

  const client: DaemonClient = {
    request(method, params) {
      return new Promise((resolve, reject) => {
        if (socket?.readyState !== WebSocket.OPEN) {
          reject(requestError("offline", "Not connected to the Nok daemon."));
          return;
        }
        const id = String(nextId++);
        pending.set(id, { method, resolve: resolve as (v: unknown) => void, reject });
        socket.send(JSON.stringify({ id, method, params } as ClientRequest));
      });
    },
    close() {
      closed = true;
      clearTimeout(retryTimer);
      failPending("Connection closed.");
      socket?.close();
    },
  };

  const onMessage = (raw: string) => {
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    const parsed = ServerMessage.safeParse(data);
    if (!parsed.success) return;
    const msg = parsed.data;
    if (msg.kind === "spaces_changed") {
      onSpaces?.(msg.spaces);
      return;
    }
    if (msg.kind === "profiles_changed") {
      onProfiles?.(msg.profiles);
      return;
    }
    if (
      msg.kind === "terminal_opened" ||
      msg.kind === "terminal_output" ||
      msg.kind === "terminal_exit"
    ) {
      onTerminal?.(msg);
      return;
    }
    if (msg.kind === "browser_command") {
      onBrowser?.(msg);
      return;
    }
    if (msg.kind !== "result" && msg.kind !== "error") {
      onPush(msg);
      return;
    }
    const entry = msg.id === null ? undefined : pending.get(msg.id);
    if (!entry || msg.id === null) return;
    pending.delete(msg.id);
    if (msg.kind === "error") {
      entry.reject(requestError(msg.error.code, msg.error.message));
      return;
    }
    const result = rpcMethods[entry.method].result.safeParse(msg.result);
    if (result.success) entry.resolve(result.data);
    else entry.reject(requestError("bad_response", result.error.message));
  };

  const open = () => {
    if (attempt === 0) onStatus("connecting");
    socket = new WebSocket(withToken(url, token));
    socket.addEventListener("open", () => {
      attempt = 0;
      onStatus("connected");
      onConnect?.(client);
    });
    socket.addEventListener("message", (e) => onMessage(String(e.data)));
    socket.addEventListener("close", () => {
      failPending("Lost connection to the Nok daemon.");
      if (closed) return;
      onStatus("offline");
      const delay = Math.min(250 * 2 ** attempt, MAX_BACKOFF_MS);
      attempt += 1;
      retryTimer = setTimeout(open, delay);
    });
  };

  open();
  return client;
}
