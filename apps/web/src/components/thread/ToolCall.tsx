import type { ToolCallView } from "@nok/client-runtime";
import { Button } from "@nok/ui/components/button";
import { ToolRow } from "@nok/ui/components/tool-row";
import { FileSearch } from "lucide-react";
import { type RepoScope, repoOf, summarizeTool } from "@/lib/tool-summary";
import { showFile } from "@/state/ui";
import { toolIcons } from "./toolIcons";

const FILE_TOOLS = new Set(["Read", "Edit", "MultiEdit", "Write", "ApplyPatch"]);

/** The repo file a Read/Edit/Write call touched, if it's inside one of the thread's repos. */
function fileOf(call: ToolCallView, repos?: RepoScope) {
  if (!FILE_TOOLS.has(call.name)) return null;
  const input = call.input as { file_path?: unknown; offset?: unknown } | null;
  const path = typeof input?.file_path === "string" ? input.file_path : null;
  const repo = path ? repoOf(path, repos) : undefined;
  if (!path || !repo) return null;
  const offset = typeof input?.offset === "number" && input.offset > 0 ? input.offset : undefined;
  return { repo: repo.name, path: path.slice(repo.path.length + 1), line: offset };
}

export function ToolCall({ call, repos }: { call: ToolCallView; repos?: RepoScope }) {
  const summary = summarizeTool(call.name, call.input, call.result, repos);
  const file = fileOf(call, repos);
  return (
    <ToolRow
      icon={toolIcons[summary.kind]}
      label={summary.label}
      meta={summary.meta}
      tone={summary.tone}
      output={call.result?.output}
      nested={call.parentToolUseId !== null}
      action={
        file && (
          <Button variant="ghost" size="xs" onClick={() => showFile(file)}>
            <FileSearch className="size-3.5" strokeWidth={1.75} />
            Show file
          </Button>
        )
      }
    />
  );
}
