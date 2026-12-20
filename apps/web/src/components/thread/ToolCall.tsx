import type { ToolCallView } from "@nok/client-runtime";
import { ToolRow } from "@nok/ui/components/tool-row";
import { type RepoScope, summarizeTool } from "@/lib/tool-summary";
import { toolIcons } from "./toolIcons";

export function ToolCall({ call, repos }: { call: ToolCallView; repos?: RepoScope }) {
  const summary = summarizeTool(call.name, call.input, call.result, repos);
  return (
    <ToolRow
      icon={toolIcons[summary.kind]}
      label={summary.label}
      meta={summary.meta}
      tone={summary.tone}
      output={call.result?.output}
      nested={call.parentToolUseId !== null}
    />
  );
}
