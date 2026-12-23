import { rpcFailure } from "../../lib/json-rpc.ts";
import type { TurnInput } from "../types.ts";
import { innerCommand } from "./command.ts";
import { COMMAND_TOOL, PATCH_TOOL } from "./normalize.ts";
import type {
  CommandExecutionRequestApprovalResponse,
  FileChangeRequestApprovalResponse,
} from "./protocol/index.ts";
import { CommandApproval, FileApproval } from "./schema.ts";

const ask = async (
  requestApproval: TurnInput["requestApproval"],
  toolName: string,
  input: unknown,
  toolCallId: string,
) => (requestApproval ? (await requestApproval({ toolName, input, toolCallId })).allow : false);

/**
 * Answers the app-server's approval requests for one turn through Nok's approval bar.
 * Anything else it asks (user input, MCP elicitation, extra permissions) is declined.
 */
export function createApprovalHandler({
  requestApproval,
  inputFor,
}: {
  requestApproval: TurnInput["requestApproval"];
  inputFor: (itemId: string) => unknown;
}) {
  return async (method: string, params: unknown): Promise<unknown> => {
    if (method === "item/commandExecution/requestApproval") {
      const req = CommandApproval.parse(params);
      const known = inputFor(req.itemId) as { command?: string; cwd?: string } | undefined;
      const input = {
        command: req.command ? innerCommand(req.command) : (known?.command ?? ""),
        cwd: req.cwd ?? known?.cwd,
        ...(req.reason ? { description: req.reason } : {}),
      };
      const allow = await ask(requestApproval, COMMAND_TOOL, input, req.itemId);
      return {
        decision: allow ? "accept" : "decline",
      } satisfies CommandExecutionRequestApprovalResponse;
    }
    if (method === "item/fileChange/requestApproval") {
      const req = FileApproval.parse(params);
      const input = inputFor(req.itemId) ?? { file_path: "", changes: [], reason: req.reason };
      const allow = await ask(requestApproval, PATCH_TOOL, input, req.itemId);
      return {
        decision: allow ? "accept" : "decline",
      } satisfies FileChangeRequestApprovalResponse;
    }
    throw rpcFailure(`Nok doesn't support ${method}.`, -32601);
  };
}
