import {
  type AllowRule,
  alwaysAllowRule,
  type GitIdentity,
  type PermissionMode,
  type ThreadRepo,
} from "@nok/contracts";
import type { ApprovalRequest, ApprovalDecision as TurnDecision } from "../adapters/types.ts";
import { commandOf, isAllowed } from "../permissions/rules.ts";
import { allowedInSession, COMMAND_TOOL, type SessionAllows } from "../permissions/session.ts";

export const EXIT_PLAN_TOOL = "ExitPlanMode";

export const PLAN_HOLD =
  "The user reviews this plan in Nok and approves it there. Stop here and don't start on it.";
export const PLAN_APPROVED = "The plan is approved. Go ahead and carry it out.";

export interface RuleStore {
  list: (repoPath: string) => Promise<AllowRule[]>;
  add: (repoPath: string, rule: AllowRule) => void;
}

const inside = (path: string, dir: string) => path === dir || path.startsWith(`${dir}/`);

/** The repo a command runs in: the one holding its cwd, else the thread's working repo. */
export function repoForCommand(repos: ThreadRepo[], input: unknown): ThreadRepo | undefined {
  const cwd = (input as { cwd?: unknown } | null)?.cwd;
  if (typeof cwd === "string") {
    const found = repos.find((r) => inside(cwd, r.path));
    if (found) return found;
  }
  return repos[0];
}

/**
 * Answers a request without asking the user, or returns null to ask. Plan mode holds the
 * plan for review in Nok; elsewhere what the user allowed for the session or the repo runs.
 */
export async function preAnswer({
  permission,
  request,
  repos,
  rules,
  allows,
}: {
  permission: PermissionMode;
  request: ApprovalRequest;
  repos: ThreadRepo[];
  rules?: RuleStore;
  allows: SessionAllows;
}): Promise<TurnDecision | null> {
  if (request.toolName === EXIT_PLAN_TOOL && permission === "plan") {
    return { allow: false, message: PLAN_HOLD };
  }
  if (permission === "plan") return null;
  if (await allowedInSession(allows, request, repos)) return { allow: true };
  if (!rules || request.toolName !== COMMAND_TOOL) return null;
  const command = commandOf(request.input);
  const repo = repoForCommand(repos, request.input);
  if (!command || !repo) return null;
  const allowed = isAllowed(await rules.list(repo.repoPath), COMMAND_TOOL, command);
  return allowed ? { allow: true } : null;
}

/** Saves the command, or its family, as a rule in the repo it ran in. */
export function rememberCommand(
  rules: RuleStore | undefined,
  repos: ThreadRepo[],
  toolName: string,
  input: unknown,
): void {
  if (!rules || toolName !== COMMAND_TOOL) return;
  const command = commandOf(input)?.trim();
  const repo = repoForCommand(repos, input);
  if (command && repo)
    rules.add(repo.repoPath, { tool: COMMAND_TOOL, command: alwaysAllowRule(command) });
}

/** Commits by the agent's own git run under the profile's identity too. */
export function gitEnv(identity: GitIdentity | null | undefined): Record<string, string> {
  if (!identity) return {};
  return {
    GIT_AUTHOR_NAME: identity.name,
    GIT_AUTHOR_EMAIL: identity.email,
    GIT_COMMITTER_NAME: identity.name,
    GIT_COMMITTER_EMAIL: identity.email,
  };
}
