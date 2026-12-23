import { z } from "zod";
import type { AcpProfile } from "../profile.ts";
import type { ToolCall } from "../schema.ts";

const Meta = z.object({ "x.ai/tool": z.object({ name: z.string() }) });
const McpCall = z.object({
  tool_name: z.string(),
  tool_input: z.record(z.string(), z.unknown()).optional(),
});
const Usage = z.object({ usage: z.object({ inputTokens: z.number(), outputTokens: z.number() }) });

const MODEL = /^\s*[*-]\s+(\S+)/;
const MCP_TOOL = /^([^_].*?)__(.+)$/;

const toolName = ({ _meta }: ToolCall) => Meta.safeParse(_meta).data?.["x.ai/tool"].name;

const labelOf = (id: string) =>
  id
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

/** xAI's CLI, which Cursor's became. Its docs offer ACP for use in other apps. */
export const grok: AcpProfile = {
  id: "grok",
  name: "Grok Build",
  command: "grok",
  // The mode is spelled out so that a looser one in the user's own settings doesn't apply here.
  args: ["--no-auto-update", "--permission-mode", "default", "agent", "stdio"],
  install: "curl -fsSL https://x.ai/cli/unified/install.sh | bash",
  signIn: "grok login",
  // Over ACP it only has these two; Nok answers what the others allow.
  modes: {
    plan: "plan",
    supervised: "default",
    auto_edit: "default",
    auto: "default",
    full_access: "default",
  },
  nokAcceptsEdits: true,
  statusArgs: ["models"],
  // Signed out, it says so and still exits 0.
  signedIn: (output) => !/not (authenticated|logged in|signed in)/i.test(output),
  modelsArgs: ["models"],
  parseModels: (output) =>
    output.split("\n").flatMap((line) => {
      const id = MODEL.exec(line)?.[1];
      return id ? [{ id, label: labelOf(id), description: null, more: false }] : [];
    }),
  sessionMeta: (rules) => ({ rules }),
  isStub: ({ kind }) => !kind,
  mapTool(call) {
    const { data } = McpCall.safeParse(call.rawInput);
    const own = toolName(call);
    const name = own === "use_tool" ? data?.tool_name : own;
    const [, server, tool] = MCP_TOOL.exec(name ?? "") ?? [];
    if (!server || !tool) return undefined;
    const input = own === "use_tool" ? data?.tool_input : call.rawInput;
    return { name: `mcp__${server}__${tool}`, input: (input ?? {}) as Record<string, unknown> };
  },
  usage: (meta) => Usage.safeParse(meta).data?.usage,
};
