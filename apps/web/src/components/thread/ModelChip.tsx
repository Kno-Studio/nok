import type { AgentModel } from "@nok/contracts";
import { Check, ChevronDown, CircleDot } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface ModelChipProps {
  agent: string;
  models: AgentModel[];
  model: string;
  onChange: (model: string) => void;
}

/** The agent and the model it runs, e.g. "Claude · Sonnet". Switching applies to the next turn. */
export function ModelChip({ agent, models, model, onChange }: ModelChipProps) {
  const current = models.find((m) => m.id === model);
  const label = current && current.id !== "default" ? `${agent} · ${current.label}` : agent;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="quiet" size="chip" />}>
        <span className="flex [&_svg]:size-3.25">
          <CircleDot strokeWidth={1.75} />
        </span>
        {label}
        <ChevronDown aria-hidden="true" className="size-2.75 opacity-70" strokeWidth={2} />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" sideOffset={6} className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{agent} model</DropdownMenuLabel>
          {models.map((m) => (
            <DropdownMenuItem key={m.id} onClick={() => onChange(m.id)}>
              <span className="flex-1">
                {m.label}
                {m.id === "default" && (
                  <span className="ml-1.5 text-note text-fg-muted">
                    from Claude Code’s settings
                  </span>
                )}
              </span>
              {m.id === model && <Check aria-label="Selected" strokeWidth={2} />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
