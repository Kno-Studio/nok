import type { AgentModel } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { Check, ChevronDown, CircleDot } from "lucide-react";

interface ModelChipProps {
  agent: string;
  models: AgentModel[];
  model: string;
  onChange: (model: string) => void;
}

export function ModelChip({ agent, models, model, onChange }: ModelChipProps) {
  const current = models.find((m) => m.id === model);
  const name = model === "default" ? null : (current?.label ?? model);
  const main = models.filter((m) => !m.more);
  const more = models.filter((m) => m.more);

  const item = (m: AgentModel) => (
    <DropdownMenuItem key={m.id} className="h-auto py-1.5" onClick={() => onChange(m.id)}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm text-ink">{m.label}</span>
        {m.description && <span className="text-sm text-fg-3">{m.description}</span>}
      </span>
      {m.id === model && <Check aria-label="Selected" strokeWidth={2} />}
    </DropdownMenuItem>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="quiet" size="chip" />}>
        <CircleDot className="size-3.5" strokeWidth={1.75} />
        {name ? `${agent} · ${name}` : agent}
        <ChevronDown aria-hidden="true" className="size-3 text-fg-4" strokeWidth={2} />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" sideOffset={6} className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{agent} model</DropdownMenuLabel>
          {main.map(item)}
        </DropdownMenuGroup>
        {more.length > 0 && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>More models</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-72">{more.map(item)}</DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
