import type { AgentStatus } from "@nok/contracts";
import { Check, CircleAlert } from "lucide-react";
import { CopyCommand } from "./CopyCommand";

/** One agent's install and sign-in state, with the fix when something's missing. */
export function AgentRow({ name, agent }: { name: string; agent: AgentStatus | null }) {
  const ready = agent?.installed && agent.signedIn;
  const Icon = ready ? Check : CircleAlert;
  return (
    <div className="flex items-start gap-2 text-sm">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink" strokeWidth={2} />
      <div className="flex min-w-0 flex-col">
        <span className="text-fg">
          {name}
          {agent?.version && (
            <span className="ml-2 font-mono text-xs text-fg-3">{agent.version}</span>
          )}
        </span>
        <span className="text-fg-3">
          {agent === null
            ? "Checking…"
            : ready
              ? `Signed in${agent.plan ? ` · ${agent.plan}` : ""}`
              : agent.message}
        </span>
        {agent?.fix && <CopyCommand command={agent.fix} />}
      </div>
    </div>
  );
}
