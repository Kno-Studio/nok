import { agents } from "./agents.ts";
import type { Drawing } from "./canvas.ts";
import { mark } from "./mark.ts";
import { memory } from "./memory.ts";
import { spaces } from "./spaces.ts";
import { worktrees } from "./worktrees.ts";

export const drawings = { spaces, agents, worktrees, memory, mark } satisfies Record<
  string,
  Drawing
>;
export type FigureName = keyof typeof drawings;
