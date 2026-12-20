import type { AgentModel } from "@nok/contracts";

/**
 * Models offered for Claude Code. The ids are `--model` aliases, which always point at the
 * latest model of each kind, so the list doesn't go stale. `default` passes no --model.
 */
export const CLAUDE_MODELS: AgentModel[] = [
  { id: "default", label: "Default" },
  { id: "opus", label: "Opus" },
  { id: "sonnet", label: "Sonnet" },
  { id: "haiku", label: "Haiku" },
];
