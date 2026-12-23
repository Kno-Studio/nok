import { type AgentId, type AgentModel, type AgentStatus, agentName } from "@nok/contracts";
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
import { splitModels } from "@/lib/agents";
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

/** The current agent's models, and the others' one step away. Theirs hand the thread over. */
export function ModelChip({ groups, agent, model, onChange }: ModelChipProps) {
  const current = groups.find((g) => g.agent === agent);
  const others = groups.filter((g) => g.agent !== agent);
  const name =
    model === "default" ? null : (current?.models.find((m) => m.id === model)?.label ?? model);
  const label = agentName(agent);

  return (
    <DropdownMenu onOpenChange={(open) => open && refreshAgents()}>
      <DropdownMenuTrigger render={<Button variant="quiet" size="chip" />}>
        <CircleDot className="size-3.5" strokeWidth={1.75} />
        {name ? `${label} · ${name}` : label}
        <ChevronDown aria-hidden="true" className="size-3 text-fg-4" strokeWidth={2} />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" sideOffset={6} className="w-64">
        {current && (
          <DropdownMenuGroup>
            <DropdownMenuLabel>{label}</DropdownMenuLabel>
            <ModelItems group={current} selected={model} onChange={onChange} />
          </DropdownMenuGroup>
        )}
        {others.length > 0 && <DropdownMenuSeparator />}
        {others.map((group) => (
          <DropdownMenuSub key={group.agent}>
            <DropdownMenuSubTrigger>{agentName(group.agent)}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-64">
              <ModelItems group={group} selected={null} onChange={onChange} />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface ModelItemsProps {
  group: ModelGroup;
  /** The thread's model, when this is its agent. */
  selected: string | null;
  onChange: ModelChipProps["onChange"];
}

function ModelItems({ group: { agent, models, update }, selected, onChange }: ModelItemsProps) {
  const { main, more } = splitModels(models, selected);
  const item = (m: AgentModel) => (
    <DropdownMenuItem key={m.id} onClick={() => onChange(m.id, agent)}>
      <span className="shrink-0 text-ink">{m.label}</span>
      {m.id === "default" && <span className="truncate text-fg-3">{m.description}</span>}
      {m.id === selected && <Check aria-label="Selected" className="ml-auto" strokeWidth={2} />}
    </DropdownMenuItem>
  );
  return (
    <>
      {main.map(item)}
      {more.length > 0 && (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>More models</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-64">{more.map(item)}</DropdownMenuSubContent>
        </DropdownMenuSub>
      )}
      {update && (
        <DropdownMenuItem onClick={() => void copyCommand(update.command)}>
          <span className="text-fg-3">Update for newer models</span>
          <Copy aria-label="Copies the command" className="ml-auto" strokeWidth={1.75} />
        </DropdownMenuItem>
      )}
    </>
  );
}
