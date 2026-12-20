import { AGENT_IDS, type AgentId, type Space } from "@nok/contracts";
import { Tooltip, TooltipContent, TooltipTrigger } from "@nok/ui/components/tooltip";
import { ShieldCheck } from "lucide-react";
import { isReady } from "@/lib/agents";
import { getSession, useNok } from "@/state/session";
import { ModelChip, type ModelGroup } from "./ModelChip";
import { RepoChip } from "./RepoChip";
import { WorktreeToggle } from "./WorktreeToggle";

interface ComposerOptionsProps {
  space: Space | null | undefined;
  model: string;
  agent: AgentId;
  /** Start screen: a toggle. Running thread: a label when on, nothing when off. */
  worktree: { on: boolean; onChange?: (on: boolean) => void } | null;
}

function ModeLabel() {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className="inline-flex h-row cursor-default items-center gap-1 px-1 text-sm text-fg-3" />
        }
      >
        <ShieldCheck className="size-3.5" strokeWidth={1.75} />
        Supervised
      </TooltipTrigger>
      <TooltipContent side="top">Asks before edits and commands</TooltipContent>
    </Tooltip>
  );
}

export function ComposerOptions({ space, model, agent, worktree }: ComposerOptionsProps) {
  const agents = useNok((s) => s.agents);
  // Agents that can run a turn, plus the current one so its choice still shows.
  const groups: ModelGroup[] = AGENT_IDS.filter((id) => id === agent || isReady(agents?.[id])).map(
    (id) => ({ agent: id, models: agents?.[id]?.models ?? [] }),
  );
  return (
    <>
      {space && <RepoChip space={space} />}
      <ModelChip groups={groups} agent={agent} model={model} onChange={getSession().setModel} />
      <ModeLabel />
      {worktree && <WorktreeToggle on={worktree.on} onChange={worktree.onChange} />}
    </>
  );
}
