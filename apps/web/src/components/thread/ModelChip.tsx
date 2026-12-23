import { AGENT_NAMES, type AgentId, type AgentModel, type AgentStatus } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { Check, ChevronDown, CircleDot, Copy } from "lucide-react";
import { copyCommand } from "@/components/setup/CopyCommand";
import { AGENT_APPS } from "@/lib/agents";
import { refreshAgents } from "@/state/agents";

export interface ModelGroup {
  agent: AgentId;
  models: AgentModel[];
  /** A newer CLI, which newer models may need. */
  update: AgentStatus["update"];
}

interface ModelChipProps {
  groups: ModelGroup[];
  agent: AgentId;
  model: string;
  onChange: (model: string, agent: AgentId) => void;
}

/** One menu for every agent's models; picking another agent's model hands the thread over. */
export function ModelChip({ groups, agent, model, onChange }: ModelChipProps) {
  const current = groups.find((g) => g.agent === agent)?.models.find((m) => m.id === model);
  const name = model === "default" ? null : (current?.label ?? model);
  const label = AGENT_NAMES[agent];

  const item = (group: AgentId) => (m: AgentModel) => (
    <DropdownMenuItem
      key={`${group}-${m.id}`}
      className={m.description ? "py-1.5" : undefined}
      onClick={() => onChange(m.id, group)}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm text-ink">{m.label}</span>
        {m.description && <span className="text-sm text-fg-3">{m.description}</span>}
      </span>
      {group === agent && m.id === model && <Check aria-label="Selected" strokeWidth={2} />}
    </DropdownMenuItem>
  );

  return (
    <DropdownMenu onOpenChange={(open) => open && refreshAgents()}>
      <DropdownMenuTrigger render={<Button variant="quiet" size="chip" />}>
        <CircleDot className="size-3.5" strokeWidth={1.75} />
        {name ? `${label} · ${name}` : label}
        <ChevronDown aria-hidden="true" className="size-3 text-fg-4" strokeWidth={2} />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" sideOffset={6} className="w-72">
        {groups.map((group, index) => {
          const main = group.models.filter((m) => !m.more);
          const more = group.models.filter((m) => m.more);
          return (
            <DropdownMenuGroup key={group.agent}>
              {index > 0 && <DropdownMenuSeparator />}
              <DropdownMenuLabel>{AGENT_NAMES[group.agent]}</DropdownMenuLabel>
              {main.map(item(group.agent))}
              {more.length > 0 && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    More {AGENT_NAMES[group.agent]} models
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-72">
                    {more.map(item(group.agent))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
              {group.update && (
                <DropdownMenuItem
                  className="py-1.5"
                  onClick={() => group.update && void copyCommand(group.update.command)}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm text-ink">
                      Update {AGENT_APPS[group.agent]} for newer models
                    </span>
                    <span className="font-mono text-xs text-fg-3">{group.update.command}</span>
                  </span>
                  <Copy aria-hidden="true" strokeWidth={1.75} />
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
