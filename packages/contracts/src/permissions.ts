import { z } from "zod";

/** How much a thread's agent may do without asking. Supervised is the default. */
export const PermissionMode = z.enum(["plan", "supervised", "auto_edit", "full_access"]);
export type PermissionMode = z.infer<typeof PermissionMode>;
export const PERMISSION_MODES = PermissionMode.options;
export const PERMISSION_NAMES: Record<PermissionMode, string> = {
  plan: "Plan",
  supervised: "Supervised",
  auto_edit: "Auto-edit",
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

export const RepoRules = z.object({
  name: z.string().min(1),
  path: z.string().min(1),
  trusted: z.boolean(),
  rules: z.array(AllowRule),
});
export type RepoRules = z.infer<typeof RepoRules>;
