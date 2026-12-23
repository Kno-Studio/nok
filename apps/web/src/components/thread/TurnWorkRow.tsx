import { WorkRow } from "@nok/ui/components/work-row";
import { useElapsed } from "@/hooks/useElapsed";
import { formatElapsed } from "@/lib/elapsed";
import { type RepoScope, summarizeTool } from "@/lib/tool-summary";
import type { TurnWork } from "@/lib/turn-work";
import { ToolCall } from "./ToolCall";

interface TurnWorkRowProps {
  work: TurnWork;
  /** When the thread's current turn started; null when it isn't running. */
  startedAt: number | null;
  repos?: RepoScope;
}

/** "Working 12s" and the latest step, then "Worked for 34s", with the turn's steps inside. */
export function TurnWorkRow({ work, startedAt, repos }: TurnWorkRowProps) {
  const { steps, workedMs, last } = work;
  const working = last && startedAt !== null;
  const elapsed = useElapsed(working ? startedAt : null);
  if (!working && workedMs === null && steps.length === 0) return null;
  const worked = workedMs === null ? null : formatElapsed(Math.max(1000, workedMs));
  const step = steps.at(-1);
  const now = () => {
    if (!step) return "Thinking";
    const { verb, target } = summarizeTool(step.name, step.input, step.result, repos);
    return `${verb} ${target}`.trim();
  };
  return (
    <WorkRow
      label={working ? "Working" : worked ? "Worked for" : "Worked"}
      now={working && now()}
      time={working ? elapsed : worked}
      working={working}
    >
      {steps.length > 0 &&
        steps.map((call) => <ToolCall key={call.id} call={call} repos={repos} />)}
    </WorkRow>
  );
}
