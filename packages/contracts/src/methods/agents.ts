import { z } from "zod";
import { AgentSession, AgentStatus } from "../agent.ts";
import { SpaceId } from "../common.ts";

export const agentMethods = {
  "agent.status": {
    params: z.object({}),
    result: AgentStatus,
  },
  "history.summary": {
    params: z.object({}),
    result: z.object({ sessions: z.number(), projects: z.number() }),
  },
  "history.sessions": {
    params: z.object({ spaceId: SpaceId }),
    result: z.object({ sessions: z.array(AgentSession) }),
  },
} as const;
