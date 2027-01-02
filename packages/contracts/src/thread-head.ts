import { z } from "zod";
import { AgentId, Effort, ModelId } from "./agent.ts";
import { ThreadMode, ThreadRepo } from "./changes.ts";
import { SpaceId, ThreadId } from "./common.ts";
import { AccessMode } from "./permissions.ts";
import { ThreadStatus } from "./thread.ts";

/** What the app shows about a thread before it's opened: everything but its transcript. */
export const ThreadHead = z.object({
  id: ThreadId,
  spaceId: SpaceId.nullable(),
  parent: z.object({ id: ThreadId, toolCallId: z.string(), canStop: z.boolean() }).nullable(),
  title: z.string(),
  status: ThreadStatus,
  turnStartedAt: z.number().nullable(),
  statusAt: z.number().nullable(),
  mode: ThreadMode,
  permission: AccessMode,
  planning: z.boolean(),
  model: ModelId,
  effort: Effort.nullable(),
  agent: AgentId,
  turnAgent: AgentId.nullable(),
  repos: z.array(ThreadRepo),
  tokens: z.object({ input: z.number(), output: z.number() }),
  scheduled: z.object({ at: z.number(), prompt: z.string() }).nullable(),
  /** Links to the pull requests its agent opened. */
  pulls: z.array(z.string()),
});
export type ThreadHead = z.infer<typeof ThreadHead>;
