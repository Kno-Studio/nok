import { rpcFailure } from "../../lib/json-rpc.ts";
import { QUESTION_TOOL } from "../../permissions/questions.ts";
import type { TurnInput } from "../types.ts";
import { innerCommand } from "./command.ts";
import { COMMAND_TOOL, PATCH_TOOL } from "./normalize.ts";
import type {
  CommandExecutionRequestApprovalResponse,
  FileChangeRequestApprovalResponse,
} from "./protocol/index.ts";
import { CommandApproval, FileApproval, UserInputAsk } from "./schema.ts";

/**
 * Answers the app-server's requests for one turn through Nok's approval card. Anything else it
 * asks (MCP elicitation, extra permissions) is declined.
 */
export function createApprovalHandler({
  requestApproval,
  inputFor,
  steer,
}: {
  requestApproval: TurnInput["requestApproval"];
  inputFor: (itemId: string) => unknown;
  /** Adds the user's words to the running turn: a decline can't carry any. */
  steer: (text: string) => void;
}) {
  const ask = async (toolName: string, input: unknown, toolCallId: string) => {
    const decision = await requestApproval?.({ toolName, input, toolCallId });
    if (!decision?.allow && decision?.reason) steer(decision.reason);
    return decision?.allow ?? false;
  };
  return async (method: string, params: unknown): Promise<unknown> => {
    if (method === "item/commandExecution/requestApproval") {
      const req = CommandApproval.parse(params);
      const known = inputFor(req.itemId) as { command?: string; cwd?: string } | undefined;
      const input = {
        command: req.command ? innerCommand(req.command) : (known?.command ?? ""),
        cwd: req.cwd ?? known?.cwd,
        ...(req.reason ? { description: req.reason } : {}),
      };
      const allow = await ask(COMMAND_TOOL, input, req.itemId);
      return {
        decision: allow ? "accept" : "decline",
      } satisfies CommandExecutionRequestApprovalResponse;
    }
    if (method === "item/fileChange/requestApproval") {
      const req = FileApproval.parse(params);
      const input = inputFor(req.itemId) ?? { file_path: "", changes: [], reason: req.reason };
      const allow = await ask(PATCH_TOOL, input, req.itemId);
      return {
        decision: allow ? "accept" : "decline",
      } satisfies FileChangeRequestApprovalResponse;
    }
    if (method === "item/tool/requestUserInput") {
      const req = UserInputAsk.parse(params);
      const questions = req.questions.map((q) => ({
        id: q.id,
        header: q.header,
        question: q.question,
        options: (q.options ?? []).map(({ label, description }) => ({ label, description })),
        multiple: false,
        secret: q.isSecret,
      }));
      const decision = await requestApproval?.({
        toolName: QUESTION_TOOL,
        input: { questions },
        toolCallId: req.itemId,
        questions,
      });
      if (!decision?.allow && decision?.reason) steer(decision.reason);
      const answers = Object.entries(decision?.answers ?? {});
      return { answers: Object.fromEntries(answers.map(([id, a]) => [id, { answers: a }])) };
    }
    throw rpcFailure(`Nok doesn't support ${method}.`, -32601);
  };
}
