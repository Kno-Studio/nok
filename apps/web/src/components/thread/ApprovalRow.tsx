import type { Approval, ApprovalDecision } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { cn } from "cn";
import { useEffect, useRef, useState } from "react";
import { describeAction, type RepoScope, repoOf } from "@/lib/tool-summary";
import { Keys } from "@/shortcuts/Keys";
import { toolIcons } from "./toolIcons";

interface ApprovalRowProps {
  approval: Approval;
  repos?: RepoScope;
  onAnswer: (approvalId: string, decision: ApprovalDecision, always?: boolean) => void;
}

/**
 * The agent is paused until you answer. A solid ink bar, the action as code, Allow / Deny.
 */
export function ApprovalRow({ approval, repos, onAnswer }: ApprovalRowProps) {
  const action = describeAction(approval.toolName, approval.input, repos);
  const input = approval.input as Record<string, unknown> | null;
  const filePath = typeof input?.file_path === "string" ? input.file_path : "";
  // With one repo the name says nothing new; with several the path already starts with it.
  const repoName = repos?.length === 1 ? repoOf(filePath, repos)?.name : undefined;
  const Icon = toolIcons[action.kind];
  const [answered, setAnswered] = useState(false);
  const answer = (decision: ApprovalDecision, always = false) => {
    setAnswered(true);
    onAnswer(approval.id, decision, always);
  };
  // Only a command can be remembered: it's saved as an exact rule in its repo.
  const command = approval.toolName === "Bash" && typeof input?.command === "string";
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
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 border-l-2 border-ink p-0 pl-3">
      <legend className="sr-only">Approval needed</legend>
      <div className="flex min-h-row flex-wrap items-center gap-2">
        <Icon aria-hidden="true" className="size-4 shrink-0 text-ink" strokeWidth={1.75} />
        <span className="text-sm text-fg-2">{action.verb}</span>
        <code className="min-w-0 truncate font-mono text-sm text-ink">{action.target}</code>
        {repoName && <span className="text-xs text-fg-3">{repoName}</span>}
        <span className="ml-auto inline-flex items-center gap-1">
          <Button
            size="xs"
            disabled={answered}
            aria-keyshortcuts="Meta+Enter"
            onClick={() => answer("allow")}
          >
            Allow <Keys id="allow" className="bg-transparent px-0 text-on-ink" />
          </Button>
          {command && (
            <Button
              size="xs"
              variant="ghost"
              disabled={answered}
              onClick={() => answer("allow", true)}
            >
              Always allow in this repo
            </Button>
          )}
          <Button
            size="xs"
            variant="ghost"
            disabled={answered}
            aria-keyshortcuts="Meta+Backspace"
            onClick={() => answer("deny")}
          >
            Deny <Keys id="deny" className="bg-transparent px-0" />
          </Button>
        </span>
      </div>
      {action.preview && (
        <pre className="max-h-60 overflow-auto rounded-row bg-raised py-2 font-mono text-xs">
          {action.preview.map(([sign, line], i) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: preview lines are positional.
              key={i}
              className={cn(
                "px-3 whitespace-pre-wrap",
                sign === "+" && "bg-add-bg text-add-fg",
                sign === "-" && "bg-del-bg text-del-fg",
                sign === " " && "text-fg-3",
              )}
            >
              <span aria-hidden="true" className="mr-2 inline-block w-2 select-none text-fg-3">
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
