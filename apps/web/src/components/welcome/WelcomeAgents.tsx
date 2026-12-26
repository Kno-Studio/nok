import { agentIds } from "@/lib/agents";
import { useNok } from "@/state/session";
import { AgentLine } from "./AgentLine";
import { CheckAgents } from "./CheckAgents";

export function WelcomeAgents() {
  const agents = useNok((s) => s.agents);
  return (
    <section aria-label="Agents" className="flex flex-col gap-1">
      <div className="flex min-h-row items-center justify-between gap-4 px-2">
        <h2 className="text-xs text-fg-3">On this computer</h2>
        <CheckAgents />
      </div>
      <ul className="flex flex-col">
        {agentIds(agents).map((id) => (
          <AgentLine key={id} id={id} status={agents?.[id] ?? null} />
        ))}
      </ul>
    </section>
  );
}
