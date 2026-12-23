import { z } from "zod";

/** How much an agent may do without asking. In Auto its own safety check stands in for the user. */
export const AccessMode = z.enum(["supervised", "auto_edit", "auto", "full_access"]);
export type AccessMode = z.infer<typeof AccessMode>;
export const ACCESS_MODES = AccessMode.options;

/** What a turn runs in: the thread's access, or Plan while planning is on. */
export const PermissionMode = z.enum(["plan", ...AccessMode.options]);
export type PermissionMode = z.infer<typeof PermissionMode>;

export interface ThreadAccess {
  permission: AccessMode;
  planning: boolean;
}

export const turnMode = ({ permission, planning }: ThreadAccess): PermissionMode =>
  planning ? "plan" : permission;

/** Threads saved before planning was its own switch have Plan as their mode. */
export const accessOf = (saved: { mode: PermissionMode; planning?: boolean }): ThreadAccess =>
  saved.mode === "plan"
    ? { permission: "supervised", planning: true }
    : { permission: saved.mode, planning: saved.planning ?? false };

export const PERMISSION_NAMES: Record<PermissionMode, string> = {
  plan: "Plan",
  supervised: "Supervised",
  auto_edit: "Auto-edit",
  auto: "Auto",
  full_access: "Full access",
};

/**
 * An always-allow rule from `<repo>/.nok/settings.json`. `command` is an exact command, or
 * `prefix:<start>` for any command that starts with it and chains nothing after.
 */
export const AllowRule = z.object({
  tool: z.literal("Bash"),
  command: z.string().trim().min(1).max(500),
});
export type AllowRule = z.infer<typeof AllowRule>;
export const RULE_PREFIX = "prefix:";

/** Anything that could run a second command after an allowed one. */
export const CHAINING = /[;&|`$<>\n\r(){}]/;

const SCRIPT_RUNNERS = new Set(["pnpm", "npm", "yarn", "bun"]);
/** These fetch or run other people's code, or publish yours, depending on what follows. */
const NOT_SCRIPTS = new Set(
  "add ci config create dlx exec global i init install link login logout publish remove set up update upgrade x".split(
    " ",
  ),
);
const SAFE_SUBCOMMANDS: Record<string, Set<string>> = {
  // Not diff, log or show: `--output` makes them write files.
  git: new Set(["add", "commit", "status"]),
  cargo: new Set(["build", "check", "clippy", "fmt", "test"]),
  go: new Set(["build", "test", "vet"]),
};

/**
 * What "Always allow" saves for a command: its family, such as `prefix:pnpm test`, when any
 * arguments after it are as safe as these ones, and otherwise just the command.
 */
export function alwaysAllowRule(command: string): string {
  const exact = command.trim();
  if (CHAINING.test(exact)) return exact;
  const [program = "", ...rest] = exact.split(/\s+/);
  if (SCRIPT_RUNNERS.has(program)) {
    const head = rest[0] === "run" ? rest.slice(0, 2) : rest.slice(0, 1);
    const script = head.at(-1) ?? "";
    const named = /^[a-z][\w:.-]*$/i.test(script) && script !== "run";
    if (!named || (head.length === 1 && NOT_SCRIPTS.has(script))) return exact;
    return `${RULE_PREFIX}${[program, ...head].join(" ")}`;
  }
  const [sub = ""] = rest;
  return SAFE_SUBCOMMANDS[program]?.has(sub) ? `${RULE_PREFIX}${program} ${sub}` : exact;
}

export const RepoRules = z.object({
  name: z.string().min(1),
  path: z.string().min(1),
  trusted: z.boolean(),
  rules: z.array(AllowRule),
});
export type RepoRules = z.infer<typeof RepoRules>;
