import type { ServerMessage } from "@nok/contracts";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { createFakeAdapter } from "../src/adapters/fake.ts";
import { createEventStore } from "../src/db/event-store.ts";
import { openDb } from "../src/db/open.ts";
import { createHandler } from "../src/handlers.ts";
import { createHub } from "../src/hub.ts";
import { createPushLog } from "../src/orchestrator/push-log.ts";
import { createThreadManager } from "../src/orchestrator/threads.ts";
import { createProfileStore } from "../src/profiles/store.ts";
import { createTerminals } from "../src/pty/terminals.ts";
import { type DaemonServer, startServer } from "../src/server.ts";
import { createSpaceStore } from "../src/spaces/store.ts";
import { fakeSpawner } from "./helpers/fake-pty.ts";

const TOKEN = "test-token";
const here = import.meta.dirname;
let server: DaemonServer;

beforeEach(async () => {
  const hub = createHub();
  const repo = (path: string) => ({
    path,
    name: path.split("/").pop() ?? path,
    branch: "main",
    git: true,
  });
  const db = openDb(":memory:");
  const log = createPushLog(createEventStore(db));
  const profiles = createProfileStore(db, { home: "/home/nok" });
  const spaces = createSpaceStore(db, {
    inspect: async (path) => repo(path),
    describe: async (path) => repo(path),
  });
  const threads = createThreadManager({
    runTurn: createFakeAdapter([
      { type: "message", messageId: "m1", role: "assistant", text: "Hi." },
      { type: "done", reason: "completed" },
    ]),
    publish: (push) => {
      const stored = log.append(push);
      if (stored) hub.broadcast(stored);
    },
    reposFor: (spaceId) => spaces.repoPaths(spaceId).map((path) => repo(path)),
  });
  const handle = createHandler({
    threads,
    spaces,
    profiles,
    log,
    terminals: createTerminals({ spawn: fakeSpawner().spawn, broadcast: hub.broadcast }),
    agentStatus: async () => {
      const ready = {
        installed: true,
        version: "1.0.0",
        signedIn: true,
        message: null,
        fix: null,
        update: null,
        models: [],
        plan: null,
        reportsLimits: true,
      };
      return { claude: ready, codex: ready };
    },
    suggestRepos: async () => [repo("/dev/suggested")],
    history: {
      summary: async () => ({ agents: [] }),
      sessions: async () =>
        [
          { agent: "claude", id: "gone", cwd: "/dev/removed" },
          ...Array.from({ length: 9 }, (_, i) => ({ agent: "claude", id: `c${i}`, cwd: here })),
          { agent: "codex", id: "x", cwd: here },
        ].map((s, i) => ({ ...s, title: "Fix the cart", updatedAt: 100 - i })),
    },
    broadcast: hub.broadcast,
  });
  server = await startServer({ port: 0, handle, hub, token: TOKEN, origins: ["nok://app"] });
});

afterEach(async () => {
  await server.close();
});

function connect(origin?: string, token = TOKEN): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const url = `ws://127.0.0.1:${server.port}/?token=${token}`;
    const ws = new WebSocket(url, origin ? { origin } : {});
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
    expect(reply).toMatchObject({
      kind: "result",
      id: "1",
      result: { protocolVersion: 10 },
    });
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

  it("lists each agent's sessions without a space, except from folders that are gone", async () => {
    const ws = await connect();
    const reply = await request(
      ws,
      JSON.stringify({ id: "1", method: "history.sessions", params: {} }),
    );
    const { sessions } = (reply as { result: { sessions: { id: string }[] } }).result;
    expect(sessions.map((s) => s.id)).toEqual(["c0", "c1", "c2", "c3", "c4", "x"]);
    ws.close();
  });

  it("starts a thread and pushes its events to the client", async () => {
    const ws = await connect();
    const received: ServerMessage[] = [];
    const finished = new Promise<void>((resolve) => {
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString()) as ServerMessage;
        received.push(msg);
        if (msg.kind === "thread_status" && msg.status === "idle") resolve();
      });
    });
    ws.send(
      JSON.stringify({
        id: "c1",
        method: "space.create",
        params: { name: "Shop", repoPaths: ["/dev/api"] },
      }),
    );
    const spaceId = await new Promise<string>((resolve) => {
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString()) as ServerMessage;
        if (msg.kind === "result" && msg.id === "c1") resolve((msg.result as { id: string }).id);
      });
    });
    ws.send(
      JSON.stringify({ id: "s1", method: "thread.start", params: { spaceId, prompt: "hello" } }),
    );
    await finished;

    expect(received.some((m) => m.kind === "result" && m.id === "s1")).toBe(true);
    const texts = received.flatMap((m) =>
      m.kind === "event" && m.event.type === "message" ? [`${m.event.role}:${m.event.text}`] : [],
    );
    expect(texts).toEqual(["user:hello", "assistant:Hi."]);
    ws.close();
  });

  it("routes terminal.stop", async () => {
    const ws = await connect();
    const params = { terminalId: "gone" };
    const reply = await request(ws, JSON.stringify({ id: "8", method: "terminal.stop", params }));
    expect(reply).toMatchObject({ kind: "error", id: "8", error: { code: "not_found" } });
    ws.close();
  });

  it("answers not_found for an unknown thread", async () => {
    const ws = await connect();
    const reply = await request(
      ws,
      JSON.stringify({ id: "9", method: "thread.interrupt", params: { threadId: "nope" } }),
    );
    expect(reply).toMatchObject({ kind: "error", id: "9", error: { code: "not_found" } });
    ws.close();
  });

  it("accepts a local page origin", async () => {
    const ws = await connect("http://localhost:5173");
    ws.close();
  });

  it("accepts an allowed app origin", async () => {
    const ws = await connect("nok://app");
    ws.close();
  });

  it("refuses a socket without the token", async () => {
    await expect(connect(undefined, "")).rejects.toThrow();
    await expect(connect(undefined, "wrong-token")).rejects.toThrow();
  });

  it("refuses a remote page origin", async () => {
    await expect(connect("https://example.com")).rejects.toThrow();
  });
});
