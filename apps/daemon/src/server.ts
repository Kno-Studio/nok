import type { AddressInfo } from "node:net";
import { ClientRequest, type ServerMessage } from "@nok/contracts";
import { type WebSocket, WebSocketServer } from "ws";
import type { Handler } from "./handlers.ts";
import type { Hub } from "./hub.ts";
import { isAllowedOrigin } from "./origin.ts";
import { isRpcError } from "./rpc-error.ts";

export interface DaemonServer {
  port: number;
  close: () => Promise<void>;
}

export interface ServerOptions {
  port: number;
  host?: string;
  handle: Handler;
  hub: Hub;
}

function send(socket: WebSocket, msg: ServerMessage): void {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(msg));
}

async function onMessage(socket: WebSocket, raw: string, handle: Handler): Promise<void> {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    send(socket, {
      kind: "error",
      id: null,
      error: { code: "bad_request", message: "Message is not valid JSON." },
    });
    return;
  }

  const parsed = ClientRequest.safeParse(data);
  if (!parsed.success) {
    const id =
      typeof (data as { id?: unknown })?.id === "string" ? (data as { id: string }).id : null;
    send(socket, {
      kind: "error",
      id,
      error: { code: "bad_request", message: parsed.error.message },
    });
    return;
  }

  try {
    send(socket, { kind: "result", id: parsed.data.id, result: await handle(parsed.data) });
  } catch (err) {
    send(socket, {
      kind: "error",
      id: parsed.data.id,
      error: isRpcError(err)
        ? { code: err.code, message: err.message }
        : { code: "internal", message: err instanceof Error ? err.message : String(err) },
    });
  }
}

/** Starts the daemon's WebSocket server on localhost. Port 0 picks a free port. */
export function startServer({
  port,
  host = "127.0.0.1",
  handle,
  hub,
}: ServerOptions): Promise<DaemonServer> {
  return new Promise((resolve, reject) => {
    const wss = new WebSocketServer({
      port,
      host,
      verifyClient: ({ origin }: { origin?: string }) => isAllowedOrigin(origin),
    });

    wss.on("connection", (socket) => {
      const remove = hub.add((msg) => send(socket, msg));
      socket.on("close", remove);
      socket.on("message", (raw) => void onMessage(socket, raw.toString(), handle));
    });

    wss.once("error", reject);
    wss.once("listening", () => {
      resolve({
        port: (wss.address() as AddressInfo).port,
        close: () =>
          new Promise<void>((done) => {
            for (const client of wss.clients) client.terminate();
            wss.close(() => done());
          }),
      });
    });
  });
}
