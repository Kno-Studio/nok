import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export interface RepoRef {
  name: string;
  path: string;
}

/** What one turn exposes through the Nok MCP server. */
export interface TurnContext {
  /** Repos the turn may search and map. The first is the working folder. */
  repos: RepoRef[];
  /** Provider-specific tools for this turn (e.g. Claude's permission prompt tool). */
  registerTools?: (server: McpServer) => void;
}

export interface TextResult {
  [key: string]: unknown;
  content: { type: "text"; text: string }[];
  isError?: boolean;
}

export const text = (value: string, isError = false): TextResult => ({
  content: [{ type: "text", text: value }],
  ...(isError ? { isError } : {}),
});
