import type { AgentEvent } from "@nok/contracts";
import type { ApprovalRequest, Subagent, SubagentHandle } from "../../src/adapters/types.ts";

export interface LoggedSubagent extends Subagent {
  events: AgentEvent[];
  asked: ApprovalRequest[];
  begun: string[];
}

/** Records what an adapter reports about the sub-agents it finds, and allows what they ask. */
export function subagentLog() {
  const subagents: LoggedSubagent[] = [];
  const startSubagent = (subagent: Subagent): SubagentHandle => {
    const logged: LoggedSubagent = { ...subagent, events: [], asked: [], begun: [] };
    subagents.push(logged);
    return {
      push: (event) => void logged.events.push(event),
      begin: (prompt) => void logged.begun.push(prompt),
      requestApproval: async (request) => {
        logged.asked.push(request);
        return { allow: true };
      },
    };
  };
  return { subagents, startSubagent };
}

export const replies = (events: AgentEvent[]) =>
  events.flatMap((e) => (e.type === "message" ? [e.text] : []));
