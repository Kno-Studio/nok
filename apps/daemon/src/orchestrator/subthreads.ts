import type { AgentEvent } from "@nok/contracts";
import type { SubagentHandle } from "../adapters/types.ts";

type EndReason = Extract<AgentEvent, { type: "done" }>["reason"];

export interface SubthreadSteps {
  begin: (prompt: string) => Promise<void>;
  event: (event: AgentEvent) => Promise<void>;
  end: (reason: EndReason) => Promise<void>;
  requestApproval: SubagentHandle["requestApproval"];
}

/**
 * Runs a sub-agent's thread from what its adapter reports. Adapters don't wait for a step to
 * finish, so steps are queued: a request is only asked once the call it's about is shown.
 */
export function runSubthread(prompt: string, steps: SubthreadSteps): SubagentHandle {
  let queue: Promise<unknown> = Promise.resolve();
  const next = <T>(step: () => Promise<T>): Promise<T> => {
    const run = queue.then(step);
    queue = run.catch(() => {});
    return run;
  };
  const inOrder = (step: () => Promise<void>) => void next(step).catch(() => {});

  inOrder(() => steps.begin(prompt));
  return {
    begin: (more) => inOrder(() => steps.begin(more)),
    push: (event) =>
      inOrder(async () => {
        await steps.event(event);
        if (event.type === "done") await steps.end(event.reason);
      }),
    // Only getting in line is queued: waiting for the user must not hold up the sub-agent's events.
    requestApproval: async (request) => {
      await next(async () => {});
      return steps.requestApproval(request);
    },
  };
}
