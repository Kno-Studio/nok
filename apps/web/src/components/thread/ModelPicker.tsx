import {
  type AgentId,
  type AgentModel,
  type AgentStatus,
  agentApp,
  agentName,
  type Effort,
} from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { ChoiceList } from "@nok/ui/components/choice-list";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@nok/ui/components/popover";
import { Tabs, TabsList, TabsTrigger } from "@nok/ui/components/tabs";
import { ChevronDown, ChevronRight, Play } from "lucide-react";
import { useState } from "react";
import { effortStops, pickerLabel, splitModels } from "@/lib/agents";
import { refreshAgents } from "@/state/agents";
import { runCommand } from "@/state/command-run";
import { EffortSlider } from "./EffortSlider";

export interface ModelGroup {
  agent: AgentId;
  models: AgentModel[];
  /** A newer CLI, which newer models may need. */
  update: AgentStatus["update"];
}

interface ModelPickerProps {
  groups: ModelGroup[];
  agent: AgentId;
  model: string;
  effort: Effort | null;
  onModel: (model: string, agent: AgentId) => void;
  onEffort: (effort: Effort | null) => void;
}

/**
 * Agent, model and thinking effort in one place. Looking at another agent changes nothing until
 * one of its models is picked, and it stays open after a pick so the effort can be set too.
 */
export function ModelPicker({ groups, agent, model, effort, onModel, onEffort }: ModelPickerProps) {
  const [viewed, setViewed] = useState<AgentId | null>(null);
  const [expanded, setExpanded] = useState(false);
  const current = groups.find((g) => g.agent === agent)?.models.find((m) => m.id === model);
  const shown = groups.find((g) => g.agent === (viewed ?? agent));
  const mine = shown?.agent === agent;
  const { main, more } = splitModels(shown?.models ?? [], mine ? model : null);
  const listed = expanded ? [...main, ...more] : main;

  const view = (next: AgentId | null) => {
    setViewed(next);
    setExpanded(false);
  };

  return (
    <Popover
      onOpenChange={(open) => {
        view(null);
        if (open) refreshAgents();
      }}
    >
      <PopoverTrigger render={<Button variant="quiet" size="chip" />}>
        {pickerLabel(agent, model, current, effort)}
        <ChevronDown aria-hidden="true" className="size-3 text-fg-4" strokeWidth={2} />
      </PopoverTrigger>
      <PopoverContent side="top" align="start" sideOffset={6} className="w-80 gap-2">
        <PopoverTitle className="sr-only">Model and thinking effort</PopoverTitle>
        {groups.length > 1 && (
          <Tabs value={shown?.agent ?? agent} onValueChange={(next) => view(next as AgentId)}>
            <TabsList className="flex-wrap">
              {groups.map((g) => (
                <TabsTrigger key={g.agent} value={g.agent}>
                  {agentName(g.agent)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
        {shown && (
          <div className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
            <ChoiceList
              label={`${agentName(shown.agent)} models`}
              options={listed.map((m) => ({
                id: m.id,
                label: m.label,
                hint: m.id === "default" ? m.description : null,
              }))}
              value={mine ? [model] : []}
              onChange={([id]) => id && onModel(id, shown.agent)}
            />
            {more.length > 0 && !expanded && (
              <Button
                variant="quiet"
                size="chip"
                className="justify-between px-2"
                onClick={() => setExpanded(true)}
              >
                More models
                <ChevronRight className="size-3.5" strokeWidth={1.75} />
              </Button>
            )}
            {shown.update && (
              <Button
                variant="quiet"
                size="chip"
                className="justify-between px-2"
                onClick={() =>
                  shown.update &&
                  void runCommand(`Update ${agentApp(shown.agent)}`, shown.update.command)
                }
              >
                Update for newer models
                <Play aria-label="Runs in a terminal" className="size-3.5" strokeWidth={1.75} />
              </Button>
            )}
          </div>
        )}
        {mine && !!current?.efforts?.length && (
          <EffortSlider
            // Another model has other stops.
            key={`${agent}/${model}`}
            {...effortStops(current, effort)}
            onChange={onEffort}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}
