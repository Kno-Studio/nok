import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export interface RepoRef {
  name: string;
  path: string;
}

export interface TurnContext {
  repos: RepoRef[];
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
