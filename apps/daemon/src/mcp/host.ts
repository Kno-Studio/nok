import { randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { PRODUCT_NAME } from "@nok/contracts";
import { DAEMON_VERSION } from "../version.ts";
import { repoMap, repoMapInput } from "./repo-map.ts";
import { search, searchInput } from "./search.ts";
import type { TurnContext } from "./types.ts";

export const MCP_PATH = "/mcp";
export const MCP_SERVER_NAME = "nok";

export interface TurnRegistration {
  token: string;
  unregister: () => void;
}

export interface McpHost {
  /** Gives a turn its own token; tools called with it see only that turn's context. */
  register: (ctx: TurnContext) => TurnRegistration;
  handle: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
}

const INSTRUCTIONS = `${PRODUCT_NAME} is the app this conversation runs in. The user sees its terminals and its browser beside the chat. To check a web app, start its dev server in the background with your own shell tool, then open it with nok_browser_open.`;

function buildServer(ctx: TurnContext): McpServer {
  const server = new McpServer(
    { name: MCP_SERVER_NAME, version: DAEMON_VERSION },
    { instructions: INSTRUCTIONS },
  );

  server.registerTool(
    "nok_search",
    {
      title: "Search the workspace",
      description: `Search every repo in this ${PRODUCT_NAME} workspace with ripgrep. Skips files ignored by git. Returns repo-relative path:line: text.`,
      inputSchema: searchInput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (args) => search(ctx.repos, args),
  );

  server.registerTool(
    "nok_repo_map",
    {
      title: "Map the workspace",
      description: `File tree of the repos in this ${PRODUCT_NAME} workspace, skipping ignored files. Folders deeper than \`depth\` are folded into file counts.`,
      inputSchema: repoMapInput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (args) => repoMap(ctx.repos, args),
  );

  ctx.registerTools?.(server);
  return server;
}

function reply(res: ServerResponse, status: number, message: string): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32001, message }, id: null }));
}

const LOCAL_HOST = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

/**
 * The Nok MCP server, hosted inside the daemon over Streamable HTTP. Stateless: every request
 * builds a server bound to the turn its bearer token belongs to.
 */
export function createMcpHost(): McpHost {
  const turns = new Map<string, TurnContext>();

  return {
    register(ctx) {
      const token = randomBytes(32).toString("base64url");
      turns.set(token, ctx);
      return { token, unregister: () => turns.delete(token) };
    },

    async handle(req, res) {
      // Agent CLIs send no Origin; a browser always does. Host must be local (DNS rebinding).
      if (req.headers.origin !== undefined || !LOCAL_HOST.test(req.headers.host ?? "")) {
        reply(res, 403, "Forbidden.");
        return;
      }
      const auth = req.headers.authorization ?? "";
      const ctx = auth.startsWith("Bearer ") ? turns.get(auth.slice(7)) : undefined;
      if (!ctx) {
        reply(res, 401, "Unknown or expired turn token.");
        return;
      }

      const server = buildServer(ctx);
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on("close", () => {
        void transport.close();
        void server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res);
    },
  };
}
