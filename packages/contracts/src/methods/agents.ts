import { z } from "zod";
import { AgentId, AgentSession, AgentStatuses } from "../agent.ts";
import { SpaceId } from "../common.ts";

export const agentMethods = {
  "agents.status": {
    params: z.object({}),
    result: AgentStatuses,
  },
  "history.summary": {
    params: z.object({}),
    result: z.object({
      agents: z.array(z.object({ agent: AgentId, sessions: z.number(), projects: z.number() })),
    }),
  },
  /** The newest sessions to pick up: a space's, or without one, each agent's from every project. */
  "history.sessions": {
    params: z.object({ spaceId: SpaceId.optional() }),
    result: z.object({ sessions: z.array(AgentSession) }),
  },
} as const;
