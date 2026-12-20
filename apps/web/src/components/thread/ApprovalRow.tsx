import type { Approval, ApprovalDecision } from "@nok/contracts";
import { cn } from "cn";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { describeAction, type RepoScope, repoOf } from "@/lib/tool-summary";
import { toolIcons } from "./toolIcons";

interface ApprovalRowProps {
  approval: Approval;
  repos?: RepoScope;
  onAnswer: (approvalId: string, decision: ApprovalDecision) => void;
}

/**
 * The agent is paused until you answer. A solid ink bar, the action as code, Allow / Deny.
 * "Always" waits for V1: Claude's prompt tool can't save a rule.
 */
export function ApprovalRow({ approval, repos, onAnswer }: ApprovalRowProps) {
  const action = describeAction(approval.toolName, approval.input, repos);
  const input = approval.input as Record<string, unknown> | null;
  const filePath = typeof input?.file_path === "string" ? input.file_path : "";
  // With one repo the name says nothing new; with several the path already starts with it.
  const repoName = repos?.length === 1 ? repoOf(filePath, repos)?.name : undefined;
  const Icon = toolIcons[action.kind];
  const [answered, setAnswered] = useState(false);
  const answer = (decision: ApprovalDecision) => {
    setAnswered(true);
    onAnswer(approval.id, decision);
  };
  const answerRef = useRef(answer);
  answerRef.current = answer;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const decision = e.key === "Enter" ? "allow" : e.key === "Backspace" ? "deny" : null;
      if (!decision) return;
      // ⌘⌫ still edits text where there is text to edit.
      const field = e.target as HTMLInputElement | HTMLTextAreaElement | null;
      if (field && "value" in field && field.value) return;
      e.preventDefault();
      answerRef.current(decision);
    };
    if (answered) return;
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [answered]);

  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 border-l-2 border-ink p-0 pl-3.5">
      <legend className="sr-only">Approval needed</legend>
      <div className="flex min-h-7.5 flex-wrap items-center gap-2.5">
        <Icon aria-hidden="true" className="size-3.5 shrink-0 text-ink" strokeWidth={1.75} />
        <span className="text-sm text-fg-2">{action.verb}</span>
        <code className="min-w-0 truncate font-mono text-note text-ink">{action.target}</code>
        {repoName && <span className="text-xs text-fg-subtle">{repoName}</span>}
        <span className="ml-auto inline-flex items-center gap-0.5">
          <Button
            size="xs"
            disabled={answered}
            aria-keyshortcuts="Meta+Enter"
            onClick={() => answer("allow")}
          >
            Allow <Kbd className="border-0 bg-transparent px-0 text-on-ink/60">⌘↵</Kbd>
          </Button>
          <Button
            size="xs"
            variant="ghost"
            disabled={answered}
            aria-keyshortcuts="Meta+Backspace"
            onClick={() => answer("deny")}
          >
            Deny <Kbd className="border-0 bg-transparent px-0 text-fg-subtle">⌘⌫</Kbd>
          </Button>
        </span>
      </div>
      {action.preview && (
        <pre className="max-h-60 overflow-auto rounded-control bg-panel py-2 font-mono text-xs leading-relaxed">
          {action.preview.map(([sign, line], i) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: preview lines are positional.
              key={i}
              className={cn(
                "px-3 whitespace-pre-wrap",
                sign === "+" && "bg-add-bg text-(--nok-add-fg-strong)",
                sign === "-" && "bg-del-bg text-(--nok-del-fg-strong)",
                sign === " " && "text-fg-muted",
              )}
            >
              <span aria-hidden="true" className="mr-2 inline-block w-2 select-none text-fg-subtle">
                {sign === " " ? "" : sign === "-" ? "−" : "+"}
              </span>
              <span className="sr-only">
                {sign === "+" ? "added: " : sign === "-" ? "removed: " : ""}
              </span>
              {line}
            </div>
          ))}
        </pre>
      )}
    </fieldset>
  );
}
