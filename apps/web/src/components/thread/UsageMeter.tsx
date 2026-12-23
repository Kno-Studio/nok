import type { AgentId } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { Meter } from "@nok/ui/components/meter";
import { Tooltip, TooltipContent, TooltipTrigger } from "@nok/ui/components/tooltip";
import { liveWindows, planName } from "@/lib/agents";
import { useNok } from "@/state/session";
import { openSettings } from "@/state/ui";

/** What's left of the agent's tightest limit. Opens Settings › Usage & details. */
export function UsageMeter({ agent }: { agent: AgentId }) {
  const plan = useNok((s) => planName(s.agents, agent));
  const reported = useNok((s) => s.threads.usage[agent]);
  const tightest = liveWindows(reported)[0];
  const left = tightest ? 100 - (tightest.usedPercent ?? 0) : null;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="quiet"
            className="app-no-drag ml-auto shrink-0 gap-2"
            onClick={() => openSettings("usage")}
          />
        }
      >
        {/* A narrow title bar gives the thread's title the room. */}
        <span className={left === null ? undefined : "hidden @xl/header:inline"}>{plan}</span>
        {left !== null && (
          <>
            <Meter label={`${plan} usage`} left={left} className="w-14" />
            <span className="font-mono">{Math.round(left)}%</span>
          </>
        )}
      </TooltipTrigger>
      <TooltipContent>
        {tightest?.window ? `Left of the ${tightest.window} limit` : "Usage & details"}
      </TooltipContent>
    </Tooltip>
  );
}
