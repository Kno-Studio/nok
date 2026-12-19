import { cn } from "cn";
import {
  Bot,
  FileText,
  Globe,
  ListChecks,
  Pencil,
  Search,
  SquareTerminal,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import type { ToolCallView } from "@/lib/thread-store";
import { summarizeTool, type ToolKind } from "@/lib/tool-summary";

const icons: Record<ToolKind, typeof FileText> = {
  read: FileText,
  edit: Pencil,
  run: SquareTerminal,
  search: Search,
  web: Globe,
  agent: Bot,
  plan: ListChecks,
  other: Wrench,
};

/** One tool call as a flat row. Collapsed by default; click to see its output. */
export function ToolRow({ call, repoPath }: { call: ToolCallView; repoPath?: string }) {
  const [open, setOpen] = useState(false);
  const summary = summarizeTool(call.name, call.input, call.result, repoPath);
  const Icon = icons[summary.kind];
  const hasOutput = Boolean(call.result?.output.trim());

  return (
    <div className={cn(call.parentToolUseId && "pl-4")}>
      <button
        type="button"
        disabled={!hasOutput}
        aria-expanded={hasOutput ? open : undefined}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-7.5 w-full items-center gap-2.5 text-left text-sm text-fg-2 enabled:hover:text-ink disabled:cursor-default"
      >
        <Icon aria-hidden="true" className="size-3.5 shrink-0 text-fg-subtle" strokeWidth={1.75} />
        <span className="flex-1 truncate">{summary.label}</span>
        <span
          className={cn(
            "font-mono text-meta",
            summary.tone === "default" && "text-fg-subtle",
            summary.tone === "denied" && "text-ink",
            summary.tone === "failed" && "text-danger",
            summary.tone === "pending" && "animate-nok-pulse text-fg-subtle",
          )}
        >
          {summary.tone === "pending" ? "…" : summary.meta}
        </span>
      </button>
      {open && hasOutput && (
        <pre className="mt-0.5 mb-2 max-h-60 overflow-auto rounded-control bg-panel px-3 py-2 font-mono text-xs whitespace-pre-wrap text-fg-2">
          {call.result?.output}
        </pre>
      )}
    </div>
  );
}
