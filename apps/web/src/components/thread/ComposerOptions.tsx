import type { AccessMode, AgentId, Effort, Space } from "@nok/contracts";
import { agentIds, isReady } from "@/lib/agents";
import { getSession, useNok } from "@/state/session";
import { ui } from "@/state/ui";
import { type ModelGroup, ModelPicker } from "./ModelPicker";
import { PermissionChip } from "./PermissionChip";
import { PlanToggle } from "./PlanToggle";
import { RepoChip } from "./RepoChip";
import { WorktreeToggle } from "./WorktreeToggle";

interface ComposerOptionsProps {
  space: Space | null | undefined;
  model: string;
  effort: Effort | null;
  agent: AgentId;
  permission: AccessMode;
  planning: boolean;
  /** Start screen: a toggle. Running thread: a label when on, nothing when off. */
  worktree: { on: boolean; onChange?: (on: boolean) => void } | null;
}

export function ComposerOptions({
  space,
  model,
  effort,
  agent,
  permission,
  planning,
  worktree,
}: ComposerOptionsProps) {
  const agents = useNok((s) => s.agents);
  // Agents that can run a turn, plus the current one so its choice still shows.
  const groups: ModelGroup[] = agentIds(agents)
    .filter((id) => id === agent || isReady(agents?.[id]))
    .map((id) => ({
      agent: id,
      models: agents?.[id]?.models ?? [],
      update: agents?.[id]?.update ?? null,
    }));
  const trusted = !!space && space.repos.length > 0 && space.repos.every((r) => r.trusted);
  const setPermission = (mode: AccessMode) => {
    if (mode === "full_access" && !trusted && space) ui.set({ trusting: space });
    else getSession().setPermission(mode);
  };
  return (
    <>
      {space && <RepoChip space={space} />}
      <ModelPicker
        groups={groups}
        agent={agent}
        model={model}
        effort={effort}
        onModel={getSession().setModel}
        onEffort={getSession().setEffort}
      />
      <PermissionChip mode={permission} asksTrust={!trusted} onChange={setPermission} />
      <PlanToggle on={planning} onChange={getSession().setPlanning} />
      {worktree && <WorktreeToggle on={worktree.on} onChange={worktree.onChange} />}
    </>
  );
}
