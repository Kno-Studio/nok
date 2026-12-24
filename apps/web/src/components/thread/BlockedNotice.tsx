import type { AgentId, AgentStatus } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { CopyCommand } from "@/components/welcome/CopyCommand";
import { agentsStage, fixTitle } from "@/lib/agents";
import { useNok } from "@/state/session";
import { openSettings } from "@/state/ui";

export interface Blocked {
  text: string;
  /** The agent that isn't ready, when that's what is in the way. */
  agent?: { id: AgentId; status: AgentStatus };
}

/** Why nothing can be sent, and what fixes it. */
export function BlockedNotice({ text, agent }: Blocked) {
  const stage = useNok((s) => agentsStage(s.agents));
  if (agent && stage !== "ready") {
    const none = stage === "none";
    return (
      <NoticeRow
        actions={
          <Button onClick={() => openSettings("agents")}>
            {none ? "Install an agent" : "Sign in to an agent"}
          </Button>
        }
      >
        {none
          ? "Nok needs a coding agent, and there are none on this computer yet."
          : "None of your coding agents is signed in."}
      </NoticeRow>
    );
  }
  const fix = agent?.status.fix;
  return (
    <NoticeRow
      tone="danger"
      actions={
        agent && fix && <CopyCommand title={fixTitle(agent.id, agent.status)} command={fix} />
      }
    >
      {text}
    </NoticeRow>
  );
}
