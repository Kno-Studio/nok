import type { ServerMessage } from "@nok/contracts";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { type DaemonServer, startServer } from "../src/server.ts";

let server: DaemonServer;

beforeEach(async () => {
  server = await startServer({ port: 0 });
});

afterEach(async () => {
  await server.close();
});

function connect(origin?: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}`, origin ? { origin } : {});
    ws.once("open", () => resolve(ws));
    ws.once("error", reject);
  });
}

function request(ws: WebSocket, payload: string): Promise<ServerMessage> {
  return new Promise((resolve) => {
    ws.once("message", (raw) => resolve(JSON.parse(raw.toString()) as ServerMessage));
    ws.send(payload);
  });
}

describe("daemon server", () => {
  it("answers hello with the protocol version", async () => {
    const ws = await connect();
    const reply = await request(
      ws,
      JSON.stringify({ id: "1", method: "hello", params: { client: "test" } }),
    );
    expect(reply).toMatchObject({ kind: "result", id: "1", result: { protocolVersion: 1 } });
    ws.close();
  });

  it("rejects invalid JSON", async () => {
    const ws = await connect();
    const reply = await request(ws, "{not json");
    expect(reply).toMatchObject({ kind: "error", id: null, error: { code: "bad_request" } });
    ws.close();
  });

  it("rejects an unknown method and echoes the id", async () => {
    const ws = await connect();
    const reply = await request(ws, JSON.stringify({ id: "7", method: "rm_rf", params: {} }));
    expect(reply).toMatchObject({ kind: "error", id: "7", error: { code: "bad_request" } });
    ws.close();
  });

  it("accepts a local page origin", async () => {
    const ws = await connect("http://localhost:5173");
    ws.close();
  });

  it("refuses a remote page origin", async () => {
    await expect(connect("https://example.com")).rejects.toThrow();
  });
});
