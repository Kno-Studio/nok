import {
  type ClientRequest,
  DAEMON_DEFAULT_PORT,
  type RpcMethod,
  type RpcParams,
  ServerMessage,
} from "@nok/contracts";

export type DaemonStatus = "connecting" | "connected" | "offline";

export interface DaemonClient {
  request: <M extends RpcMethod>(method: M, params: RpcParams<M>) => void;
  close: () => void;
}

const DEFAULT_URL = `ws://127.0.0.1:${DAEMON_DEFAULT_PORT}`;
const MAX_BACKOFF_MS = 5000;

/**
 * Keeps one socket to the daemon open, reconnecting with backoff, and says hello on each connect.
 * Typed against @nok/contracts; anything the daemon sends that fails the schema is dropped.
 */
export function connectDaemon(
  onStatus: (status: DaemonStatus) => void,
  url: string = import.meta.env.VITE_NOK_DAEMON_URL ?? DEFAULT_URL,
): DaemonClient {
  let socket: WebSocket | undefined;
  let attempt = 0;
  let nextId = 1;
  let closed = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const send = (req: ClientRequest) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(req));
  };

  const request = <M extends RpcMethod>(method: M, params: RpcParams<M>) => {
    send({ id: String(nextId++), method, params } as ClientRequest);
  };

  const open = () => {
    onStatus(attempt === 0 ? "connecting" : "offline");
    socket = new WebSocket(url);

    socket.addEventListener("open", () => {
      attempt = 0;
      request("hello", { client: "web" });
    });

    socket.addEventListener("message", (e) => {
      let data: unknown;
      try {
        data = JSON.parse(String(e.data));
      } catch {
        return;
      }
      const parsed = ServerMessage.safeParse(data);
      if (parsed.success && parsed.data.kind === "result") onStatus("connected");
    });

    socket.addEventListener("close", () => {
      if (closed) return;
      onStatus("offline");
      const delay = Math.min(250 * 2 ** attempt, MAX_BACKOFF_MS);
      attempt += 1;
      retryTimer = setTimeout(open, delay);
    });
  };

  open();

  return {
    request,
    close: () => {
      closed = true;
      clearTimeout(retryTimer);
      socket?.close();
    },
  };
}
