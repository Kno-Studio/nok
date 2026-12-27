import { homedir } from "node:os";
import { join, sep } from "node:path";

/** Claude writes its plan to a file here, then submits it with ExitPlanMode. */
const PLANS = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "plans") + sep;

interface Edit {
  content?: string;
  old_string?: string;
  new_string?: string;
  replace_all?: boolean;
  edits?: Edit[];
}

function applyEdit(plan: string, edit: Edit): string {
  if (typeof edit.content === "string") return edit.content;
  if (edit.edits) return edit.edits.reduce(applyEdit, plan);
  const { old_string: from, new_string: to } = edit;
  if (!from || to === undefined || plan.includes(to)) return plan;
  return edit.replace_all ? plan.replaceAll(from, () => to) : plan.replace(from, () => to);
}

/**
 * Claude can change the plan file and submit the plan in one go. What it submits is then read
 * from the file too early, so changes still under way are added to it here.
 */
export function createPlanFile() {
  const underWay = new Map<string, Edit>();
  return {
    /** True when the edit is to Claude's plan file rather than the user's work. */
    edit(toolCallId: string, path: string, input: unknown): boolean {
      if (!path.startsWith(PLANS)) return false;
      underWay.set(toolCallId, input as Edit);
      return true;
    },
    /** True when the result belongs to one of those edits. */
    finish: (toolCallId: string) => underWay.delete(toolCallId),
    submitted(input: unknown): unknown {
      const { plan } = (input ?? {}) as { plan?: unknown };
      if (typeof plan !== "string" || underWay.size === 0) return input;
      return { ...(input as object), plan: [...underWay.values()].reduce(applyEdit, plan) };
    },
  };
}
