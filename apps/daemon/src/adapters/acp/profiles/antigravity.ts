import { z } from "zod";
import type { AcpProfile } from "../profile.ts";

const Command = z.object({ CommandLine: z.string(), Cwd: z.string().optional() });
const McpCall = z.object({
  ServerName: z.string(),
  ToolName: z.string(),
  Arguments: z.record(z.string(), z.unknown()).optional(),
});
const Steps = z.object({
  steps: z.array(z.object({ title: z.string(), status: z.string() })),
});

const WRAPPER = /^Command exited with code -?\d+\.\n\nCommand output:\n/;

/** Google's CLI. Its terms allow running the unmodified CLI behind another interface over ACP. */
export const antigravity: AcpProfile = {
  id: "antigravity",
  name: "Antigravity",
  command: "agy",
  args: ["acp"],
  install: "curl -fsSL https://antigravity.google/cli/install.sh | bash",
  signIn: "agy login",
  modes: {
    plan: "plan",
    supervised: "default",
    auto_edit: "accept-edits",
    auto: "auto",
    // It has no such mode over ACP, so Nok also says yes to whatever it still asks.
    full_access: "auto",
  },
  statusArgs: ["login", "--status"],
  modelsArgs: ["models"],
  parseModels: (output) =>
    output.split("\n").flatMap((line) => {
      const [id, label] = line.split("\t");
      if (!id || !label) return [];
      return [{ id: id.trim(), label: label.trim(), description: null, more: false }];
    }),
  sessionMeta: (append) => ({ antigravity: { systemPrompt: { append } } }),
  mapTool({ name, rawInput }) {
    if (name === "run_command") {
      const { data } = Command.safeParse(rawInput);
      return data && { name: "Bash", input: { command: data.CommandLine, cwd: data.Cwd } };
    }
    if (name === "call_mcp_tool") {
      const { data } = McpCall.safeParse(rawInput);
      return (
        data && { name: `mcp__${data.ServerName}__${data.ToolName}`, input: data.Arguments ?? {} }
      );
    }
    return undefined;
  },
  isQuestion: ({ toolCallId }) => toolCallId.startsWith("interaction_"),
  planSteps({ name, rawInput }) {
    if (name !== "update_steps") return undefined;
    return Steps.safeParse(rawInput).data?.steps.map(({ title, status }) => ({
      text: title,
      status: status === "completed" || status === "in_progress" ? status : "pending",
    }));
  },
  cleanOutput: (output) => output.replace(WRAPPER, "").replaceAll("\r\n", "\n"),
};
