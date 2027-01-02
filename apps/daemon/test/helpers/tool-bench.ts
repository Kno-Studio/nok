import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { PermissionMode } from "@nok/contracts";
import type { ApprovalRequest } from "../../src/adapters/types.ts";
import type { RegisterTools, ToolScope } from "../../src/tools/scope.ts";

/** Calls a thread's tools the way an agent does, and records what the user was asked. */
export function toolBench(
  tools: (scope: ToolScope) => RegisterTools,
  { permission = "supervised" as PermissionMode, allow = true, roots = ["/dev/shop-api"] } = {},
) {
  const asked: ApprovalRequest[] = [];
  const scope: ToolScope = {
    threadId: "t1",
    spaceId: "s1",
    cwd: roots[0] ?? "",
    roots,
    permission: () => permission,
    ask: async (request) => {
      asked.push(request);
      return allow ? { allow } : { allow, message: "No." };
    },
    granted: new Set(),
  };
  const ready = (async () => {
    const server = new McpServer({ name: "nok", version: "0" });
    tools(scope)(server);
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "0" });
    await Promise.all([server.connect(a), client.connect(b)]);
    return client;
  })();
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await (await ready).callTool({ name, arguments: args });
    const content = result.content as { type: string; text?: string }[];
    return {
      text: content.map((c) => c.text ?? `[${c.type}]`).join("\n"),
      isError: result.isError === true,
    };
  };
  return { call, asked };
}
