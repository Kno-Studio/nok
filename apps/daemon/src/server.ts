import type { AddressInfo } from "node:net";
import { ClientRequest, type ServerMessage } from "@nok/contracts";
import { type WebSocket, WebSocketServer } from "ws";
import { handleRequest } from "./handlers.ts";
import { isAllowedOrigin } from "./origin.ts";

export interface DaemonServer {
  port: number;
  close: () => Promise<void>;
}

export interface ServerOptions {
  port: number;
  host?: string;
}

function send(socket: WebSocket, msg: ServerMessage): void {
  socket.send(JSON.stringify(msg));
}

function onMessage(socket: WebSocket, raw: string): void {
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
    send(socket, { kind: "result", id: parsed.data.id, result: handleRequest(parsed.data) });
  } catch (err) {
    send(socket, {
      kind: "error",
      id: parsed.data.id,
      error: { code: "internal", message: err instanceof Error ? err.message : String(err) },
    });
  }
}

/** Starts the daemon's WebSocket server on localhost. Port 0 picks a free port. */
export function startServer({ port, host = "127.0.0.1" }: ServerOptions): Promise<DaemonServer> {
  return new Promise((resolve, reject) => {
    const wss = new WebSocketServer({
      port,
      host,
      verifyClient: ({ origin }: { origin?: string }) => isAllowedOrigin(origin),
    });

    wss.on("connection", (socket) => {
      socket.on("message", (raw) => onMessage(socket, raw.toString()));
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
