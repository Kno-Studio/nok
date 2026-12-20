import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { ClientRequest, type ServerMessage } from "@nok/contracts";
import { type WebSocket, WebSocketServer } from "ws";
import type { Handler } from "./handlers.ts";
import type { Hub } from "./hub.ts";
import { MCP_PATH, type McpHost } from "./mcp/host.ts";
import { hasToken, isAllowedOrigin } from "./origin.ts";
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
  mcp?: McpHost;
  /** Every WebSocket must carry this as `?token=`. */
  token: string;
  /** Page origins allowed besides localhost, e.g. "nok://app". */
  origins?: readonly string[];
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

function onHttp(req: IncomingMessage, res: ServerResponse, mcp: McpHost | undefined): void {
  const path = (req.url ?? "").split("?")[0];
  if (mcp && path === MCP_PATH) {
    mcp.handle(req, res).catch((err: unknown) => {
      if (!res.headersSent) res.writeHead(500);
      res.end(err instanceof Error ? err.message : "Internal error");
    });
    return;
  }
  res.writeHead(404).end();
}

export function startServer({
  port,
  host = "127.0.0.1",
  handle,
  hub,
  mcp,
  token,
  origins = [],
}: ServerOptions): Promise<DaemonServer> {
  return new Promise((resolve, reject) => {
    const http = createServer((req, res) => onHttp(req, res, mcp));
    const wss = new WebSocketServer({
      server: http,
      verifyClient: ({ origin, req }: { origin?: string; req: IncomingMessage }) =>
        isAllowedOrigin(origin, origins) && hasToken(req, token),
    });

    wss.on("connection", (socket) => {
      const remove = hub.add((msg) => send(socket, msg));
      socket.on("close", remove);
      socket.on("message", (raw) => void onMessage(socket, raw.toString(), handle));
    });

    http.once("error", reject);
    http.listen(port, host, () => {
      resolve({
        port: (http.address() as AddressInfo).port,
        close: () =>
          new Promise<void>((done) => {
            for (const client of wss.clients) client.terminate();
            wss.close();
            http.closeAllConnections();
            http.close(() => done());
          }),
      });
    });
  });
}
