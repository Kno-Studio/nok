import type { PermissionMode } from "@nok/contracts";
import type { RepoRef } from "../../mcp/types.ts";
import type { AskForApproval } from "./protocol/v2/AskForApproval.ts";
import type { SandboxMode } from "./protocol/v2/SandboxMode.ts";
import type { SandboxPolicy } from "./protocol/v2/SandboxPolicy.ts";

interface CodexMode {
  approvalPolicy: AskForApproval;
  sandbox: SandboxMode;
}

/**
 * Every ask goes to the user, never Codex's own reviewer. Supervised asks before anything not
 * known to be read-only; Auto-edit lets Codex work inside the sandbox and ask to leave it.
 */
export const CODEX_MODES: Record<PermissionMode, CodexMode> = {
  plan: { approvalPolicy: "untrusted", sandbox: "read-only" },
  supervised: { approvalPolicy: "untrusted", sandbox: "workspace-write" },
  auto_edit: { approvalPolicy: "on-request", sandbox: "workspace-write" },
  full_access: { approvalPolicy: "never", sandbox: "danger-full-access" },
};

/** Codex has no plan mode of its own, so Plan is a read-only sandbox plus this ask. */
export const PLAN_INSTRUCTIONS =
  "You are in Plan mode. Read what you need, then reply with a step-by-step plan. Don't change files or run commands that change anything: the user approves the plan in Nok first.";

/** The first repo is the working folder; the others are writable roots. */
export function sandboxPolicy(mode: PermissionMode, repos: RepoRef[]): SandboxPolicy {
  const sandbox = CODEX_MODES[mode].sandbox;
  if (sandbox === "read-only") return { type: "readOnly", networkAccess: false };
  if (sandbox === "danger-full-access") return { type: "dangerFullAccess" };
  return {
    type: "workspaceWrite",
    writableRoots: repos.slice(1).map((r) => r.path),
    networkAccess: false,
    excludeTmpdirEnvVar: false,
    excludeSlashTmp: false,
  };
}
