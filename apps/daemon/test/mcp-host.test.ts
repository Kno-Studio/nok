import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createHub } from "../src/hub.ts";
import { createMcpHost, type McpHost } from "../src/mcp/host.ts";
import { type DaemonServer, startServer } from "../src/server.ts";
import { tempRepo } from "./helpers/temp-repo.ts";

let server: DaemonServer;
let mcp: McpHost;
let url: string;

beforeEach(async () => {
  mcp = createMcpHost();
  server = await startServer({
    port: 0,
    hub: createHub(),
    mcp,
    handle: async () => ({}) as never,
    token: "t",
  });
  url = `http://127.0.0.1:${server.port}/mcp`;
});

afterEach(() => server.close());

async function connect(token: string): Promise<Client> {
  const client = new Client({ name: "test", version: "0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}

const textOf = (result: unknown) =>
  (result as { content: { text: string }[] }).content.map((c) => c.text).join("\n");

describe("MCP host", () => {
  it("refuses requests without a known token", async () => {
    const res = await fetch(url, {
      method: "POST",
      body: "{}",
      headers: { authorization: "Bearer nope" },
    });
    expect(res.status).toBe(401);
  });

  it("refuses browser requests even with a token", async () => {
    const { token } = mcp.register({ repos: [] });
    const res = await fetch(url, {
      method: "POST",
      body: "{}",
      headers: { authorization: `Bearer ${token}`, origin: "http://localhost:5173" },
    });
    expect(res.status).toBe(403);
  });

  it("stops serving a turn once it unregisters", async () => {
    const reg = mcp.register({ repos: [] });
    reg.unregister();
    await expect(connect(reg.token)).rejects.toThrow();
  });

  it("lists the read-only tools", async () => {
    const client = await connect(mcp.register({ repos: [] }).token);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["nok_repo_map", "nok_search"]);
    expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true);
    await client.close();
  });

  it("searches the turn's repo, skipping ignored files", async () => {
    const path = tempRepo({
      ".gitignore": "dist\n",
      "src/a.ts": "const x = 1; // TODO: one\n",
      "dist/a.js": "// TODO: built\n",
    });
    const client = await connect(mcp.register({ repos: [{ name: "app", path }] }).token);
    const result = await client.callTool({ name: "nok_search", arguments: { query: "TODO" } });
    expect(textOf(result)).toBe("src/a.ts:1:const x = 1; // TODO: one");
    const none = await client.callTool({ name: "nok_search", arguments: { query: "absent" } });
    expect(textOf(none)).toMatch(/No matches/);
    await client.close();
  });

  it("prefixes results with the repo name when there are several", async () => {
    const a = tempRepo({ "x.ts": "needle\n" });
    const b = tempRepo({ "y.ts": "needle\n" });
    const client = await connect(
      mcp.register({
        repos: [
          { name: "api", path: a },
          { name: "web", path: b },
        ],
      }).token,
    );
    const result = await client.callTool({ name: "nok_search", arguments: { query: "needle" } });
    expect(textOf(result).split("\n")).toEqual(["api/x.ts:1:needle", "web/y.ts:1:needle"]);
    await client.close();
  });

  it("maps the repo, folding deep folders into counts", async () => {
    const path = tempRepo({
      "README.md": "",
      "src/index.ts": "",
      "src/lib/a.ts": "",
      "src/lib/deep/b.ts": "",
    });
    const client = await connect(mcp.register({ repos: [{ name: "app", path }] }).token);
    const result = await client.callTool({ name: "nok_repo_map", arguments: { depth: 2 } });
    expect(textOf(result)).toBe(
      ["app/ (4 files)", "  src/", "    lib/ (2 files)", "    index.ts", "  README.md"].join("\n"),
    );
    const outside = await client.callTool({ name: "nok_repo_map", arguments: { path: "../x" } });
    expect(outside.isError).toBe(true);
    await client.close();
  });
});
