import { MCP_SERVER_NAME } from "../../mcp/host.ts";
import type { RepoRef } from "../../mcp/types.ts";
import type { ThreadStartParams, TurnStartParams } from "./protocol/index.ts";

/** "default" means the CLI's own default model, so nothing is sent. */
export const pickModel = (model?: string) => (model && model !== "default" ? model : null);

/**
 * Supervised: Codex asks before any edit or command that isn't known to be read-only, and
 * every ask comes to the user, never to Codex's own reviewer.
 */
const SUPERVISED = { approvalPolicy: "untrusted", approvalsReviewer: "user" } as const;

export function threadParams({
  cwd,
  model,
  instructions,
  mcp,
}: {
  cwd: string;
  model?: string;
  instructions?: string;
  mcp?: { url: string; token: string };
}): ThreadStartParams {
  return {
    cwd,
    model: pickModel(model),
    ...SUPERVISED,
    sandbox: "workspace-write",
    developerInstructions: instructions ?? null,
    // Goes to Codex over stdin, so the turn token never shows in a process listing.
    config: mcp
      ? {
          [`mcp_servers.${MCP_SERVER_NAME}`]: {
            url: mcp.url,
            http_headers: { Authorization: `Bearer ${mcp.token}` },
          },
        }
      : null,
    serviceName: "nok",
  };
}

/** The first repo is the working folder; the others are writable roots. */
export function turnParams({
  threadId,
  prompt,
  repos,
  model,
}: {
  threadId: string;
  prompt: string;
  repos: RepoRef[];
  model?: string;
}): TurnStartParams {
  const [workdir, ...others] = repos;
  return {
    threadId,
    input: [{ type: "text", text: prompt, text_elements: [] }],
    cwd: workdir?.path ?? null,
    model: pickModel(model),
    ...SUPERVISED,
    sandboxPolicy: {
      type: "workspaceWrite",
      writableRoots: others.map((r) => r.path),
      networkAccess: false,
      excludeTmpdirEnvVar: false,
      excludeSlashTmp: false,
    },
  };
}
