import type { PermissionMode } from "@nok/contracts";
import { MCP_SERVER_NAME } from "../../mcp/host.ts";
import type { RepoRef } from "../../mcp/types.ts";
import { CODEX_MODES, PLAN_INSTRUCTIONS, sandboxPolicy } from "./modes.ts";
import type { ThreadForkParams, ThreadStartParams, TurnStartParams } from "./protocol/index.ts";

/** "default" means the CLI's own default model, so nothing is sent. */
export const pickModel = (model?: string) => (model && model !== "default" ? model : null);

export function threadParams({
  cwd,
  model,
  instructions,
  mcp,
  permission = "supervised",
}: {
  cwd: string;
  model?: string;
  instructions?: string;
  mcp?: { url: string; token: string };
  permission?: PermissionMode;
}): ThreadStartParams {
  const mode = CODEX_MODES[permission];
  return {
    cwd,
    model: pickModel(model),
    approvalPolicy: mode.approvalPolicy,
    approvalsReviewer: mode.approvalsReviewer,
    sandbox: mode.sandbox,
    developerInstructions: instructions ?? null,
    // Goes to Codex over stdin, so the turn token never shows in a process listing.
    config: mcp
      ? {
          [`mcp_servers.${MCP_SERVER_NAME}`]: {
            url: mcp.url,
            http_headers: { Authorization: `Bearer ${mcp.token}` },
            // Nok's tools ask the user themselves, and wait as long as that takes.
            default_tools_approval_mode: "approve",
            tool_timeout_sec: 24 * 60 * 60,
          },
        }
      : null,
    serviceName: "nok",
  };
}

/** Copies the thread up to and with `lastTurnId`; the original stays as it is. */
export function forkParams(
  params: ThreadStartParams,
  threadId: string,
  lastTurnId: string,
): ThreadForkParams {
  const { cwd, model, approvalPolicy, approvalsReviewer, sandbox, developerInstructions, config } =
    params;
  return {
    threadId,
    lastTurnId,
    cwd,
    model,
    approvalPolicy,
    approvalsReviewer,
    sandbox,
    developerInstructions,
    config,
    excludeTurns: true,
  };
}

/**
 * Mode goes on every turn, since the thread's own setting is only its starting point. The
 * plan ask rides on the turn too, so leaving Plan mode drops it.
 */
export function turnParams({
  threadId,
  prompt,
  images = [],
  repos,
  model,
  effort,
  permission = "supervised",
}: {
  threadId: string;
  prompt: string;
  images?: { path: string }[];
  repos: RepoRef[];
  model?: string;
  effort?: string;
  permission?: PermissionMode;
}): TurnStartParams {
  return {
    threadId,
    input: [
      ...(permission === "plan"
        ? [{ type: "text" as const, text: PLAN_INSTRUCTIONS, text_elements: [] }]
        : []),
      ...images.map(({ path }) => ({ type: "localImage" as const, path })),
      ...(prompt ? [{ type: "text" as const, text: prompt, text_elements: [] }] : []),
    ],
    cwd: repos[0]?.path ?? null,
    model: pickModel(model),
    effort: effort ?? null,
    approvalPolicy: CODEX_MODES[permission].approvalPolicy,
    approvalsReviewer: CODEX_MODES[permission].approvalsReviewer,
    sandboxPolicy: sandboxPolicy(permission, repos),
  };
}
