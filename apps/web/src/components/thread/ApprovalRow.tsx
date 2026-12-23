import { type Approval, type ApprovalDecision, alwaysAllowRule, RULE_PREFIX } from "@nok/contracts";
import { AskCard } from "@nok/ui/components/ask-card";
import { Button } from "@nok/ui/components/button";
import { CommandBlock } from "@nok/ui/components/command-block";
import { DiffLines } from "@nok/ui/components/diff-lines";
import { LineCounts } from "@nok/ui/components/line-counts";
import { useEffect, useRef, useState } from "react";
import { countLines } from "@/lib/line-diff";
import { nokToolName } from "@/lib/nok-tools";
import {
  type ActionSummary,
  describeAction,
  editLines,
  type RepoScope,
  repoOf,
} from "@/lib/tool-summary";
import { Keys } from "@/shortcuts/Keys";
import { toolIcons, toolTints } from "./toolIcons";

interface ApprovalRowProps {
  approval: Approval;
  repos?: RepoScope;
  onAnswer: (approvalId: string, decision: ApprovalDecision, always?: boolean) => void;
}

/**
 * The agent is paused until you answer: the command or diff in full, then Allow or Deny.
 */
export function ApprovalRow({ approval, repos, onAnswer }: ApprovalRowProps) {
  const action = describeAction(approval.toolName, approval.input, repos);
  const input = approval.input as Record<string, unknown> | null;
  const filePath = typeof input?.file_path === "string" ? input.file_path : "";
  // With one repo the name says nothing new; with several the path already starts with it.
  const repoName = repos?.length === 1 ? repoOf(filePath, repos)?.name : undefined;
  const cwd = typeof input?.cwd === "string" ? input.cwd : undefined;
  const [answered, setAnswered] = useState(false);
  const answer = (decision: ApprovalDecision, always = false) => {
    setAnswered(true);
    onAnswer(approval.id, decision, always);
  };
  const command =
    approval.toolName === "Bash" && typeof input?.command === "string" ? input.command : null;
  const typed = nokToolName(approval.toolName) === "nok_terminal_write";
  const rule = command === null ? "" : alwaysAllowRule(command);
  const family = rule.startsWith(RULE_PREFIX) ? rule.slice(RULE_PREFIX.length) : null;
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

  const dir = action.target.slice(0, action.target.lastIndexOf("/"));
  const lines = editLines(approval.toolName, approval.input);
  return (
    <AskCard
      icon={toolIcons[action.kind]}
      tint={toolTints[action.kind]}
      title={typed ? "Type this in the terminal?" : titleOf(action)}
      description={
        action.description ?? repoName ?? (typed ? cwd : action.kind === "edit" ? dir : undefined)
      }
      aside={lines && approval.toolName !== "Write" && <LineCounts {...countLines(lines)} />}
      options={
        // Only a command can be remembered: it's saved as a rule in its repo.
        command !== null && (
          <Button variant="quiet" disabled={answered} onClick={() => answer("allow", true)}>
            {family ? `Always allow “${family}” here` : "Always allow in this repo"}
          </Button>
        )
      }
      actions={
        <>
          <Button
            variant="soft"
            disabled={answered}
            aria-keyshortcuts="Meta+Backspace"
            onClick={() => answer("deny")}
          >
            Deny <Keys id="deny" className="h-4 min-w-0 bg-transparent px-0" />
          </Button>
          <Button
            disabled={answered}
            aria-keyshortcuts="Meta+Enter"
            onClick={() => answer("allow")}
          >
            Allow <Keys id="allow" className="h-4 min-w-0 bg-transparent px-0 text-on-ink/70" />
          </Button>
        </>
      }
    >
      {command !== null || typed ? (
        <CommandBlock command={action.target} />
      ) : (
        action.preview && <DiffLines lines={action.preview} />
      )}
    </AskCard>
  );
}

function titleOf({ kind, verb, target }: ActionSummary) {
  if (kind === "read" && target === "the terminal") return "Let the agent read your terminals?";
  if (kind === "run") return "Run this command?";
  if (kind === "edit") return `${verb} ${target.slice(target.lastIndexOf("/") + 1)}?`;
  return `${verb} ${target}?`;
}
