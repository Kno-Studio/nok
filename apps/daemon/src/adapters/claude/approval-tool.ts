import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ApprovalDecision, ApprovalRequest } from "../types.ts";
import { APPROVE_TOOL } from "./args.ts";

/**
 * Claude doesn't document what it sends the permission prompt tool, so accept anything
 * and read the fields we know from recordings.
 */
const PromptToolInput = z.looseObject({
  tool_name: z.string().optional(),
  input: z.unknown().optional(),
  tool_use_id: z.string().optional(),
});

export function parseApprovalRequest(args: unknown): ApprovalRequest {
  const parsed = PromptToolInput.safeParse(args);
  const data = parsed.success ? parsed.data : {};
  return {
    toolName: data.tool_name ?? "unknown",
    input: data.input ?? {},
    toolCallId: data.tool_use_id ?? null,
  };
}

/**
 * Claude's documented answer: exactly one text block holding JSON. No structuredContent,
 * which is why the tool declares no outputSchema.
 */
export function formatDecision(decision: ApprovalDecision) {
  const body = decision.allow
    ? { behavior: "allow" }
    : { behavior: "deny", message: decision.message ?? "The user denied this action." };
  return { content: [{ type: "text" as const, text: JSON.stringify(body) }] };
}

const KEEPALIVE_MS = 30_000;

/** Registers `approve`: asks the person through `decide`, which never rejects. */
export function registerApproveTool(
  server: McpServer,
  decide: (request: ApprovalRequest, raw: unknown) => Promise<ApprovalDecision>,
): void {
  server.registerTool(
    APPROVE_TOOL,
    {
      title: "Ask the user",
      description:
        "Nok's permission prompt: shows the action to the user and returns their decision.",
      inputSchema: PromptToolInput,
    },
    async (args, extra) => {
      // Progress notifications keep the call alive if Claude's idle timeout is still on.
      const progressToken = extra._meta?.progressToken;
      let progress = 0;
      const keepalive =
        progressToken === undefined
          ? undefined
          : setInterval(() => {
              progress += 1;
              void extra
                .sendNotification({
                  method: "notifications/progress",
                  params: { progressToken, progress, message: "Waiting for the user" },
                })
                .catch(() => {});
            }, KEEPALIVE_MS);
      try {
        return formatDecision(await decide(parseApprovalRequest(args), args));
      } catch {
        return formatDecision({
          allow: false,
          message: "Nok could not ask the user, so this was denied.",
        });
      } finally {
        clearInterval(keepalive);
      }
    },
  );
}
