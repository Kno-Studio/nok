import type { TerminalReport } from "@nok/contracts";
import { CommandBlock } from "@nok/ui/components/command-block";
import { ToolRow } from "@nok/ui/components/tool-row";
import { toolIcons, toolTints } from "./toolIcons";

const STATES = { finished: null, running: "still running", ended: "shell ended" };

/** A command the user ran from the thread. What it printed, which the agent got, opens below. */
export function TerminalReportRow({ command, output, state }: TerminalReport) {
  return (
    <div data-turn>
      <ToolRow
        icon={toolIcons.run}
        tint={toolTints.run}
        meta={STATES[state]}
        details={<CommandBlock command={command} output={output || "It printed nothing."} />}
      >
        <span className="text-fg-3">You ran </span>
        <span className="font-mono text-xs">{command}</span>
      </ToolRow>
    </div>
  );
}
