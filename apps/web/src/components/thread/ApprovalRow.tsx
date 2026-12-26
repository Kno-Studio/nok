import {
  type Approval,
  type ApprovalDecision,
  alwaysAllowRule,
  type RememberScope,
  RULE_PREFIX,
} from "@nok/contracts";
import { AskCard } from "@nok/ui/components/ask-card";
import { Button } from "@nok/ui/components/button";
import { CommandBlock } from "@nok/ui/components/command-block";
import { DiffLines } from "@nok/ui/components/diff-lines";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { LineCounts } from "@nok/ui/components/line-counts";
import { Ellipsis } from "lucide-react";
import { useState } from "react";
import { useAnswerKeys } from "@/hooks/useAnswerKeys";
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
import type { AnswerApproval } from "./TranscriptRow";
import { toolIcons, toolTints } from "./toolIcons";

interface ApprovalRowProps {
  approval: Approval;
  repos?: RepoScope;
  onAnswer: AnswerApproval;
  onStop: () => void;
}

/**
 * The agent is paused until you answer: the command or diff in full, then Approve or Decline.
 */
export function ApprovalRow({ approval, repos, onAnswer, onStop }: ApprovalRowProps) {
  const action = describeAction(approval.toolName, approval.input, repos);
  const input = approval.input as Record<string, unknown> | null;
  const filePath = typeof input?.file_path === "string" ? input.file_path : "";
  // With one repo the name says nothing new; with several the path already starts with it.
  const repoName = repos?.length === 1 ? repoOf(filePath, repos)?.name : undefined;
  const cwd = typeof input?.cwd === "string" ? input.cwd : undefined;
  const [answered, setAnswered] = useState(false);
  const answer = (decision: ApprovalDecision, remember?: RememberScope) => {
    setAnswered(true);
    onAnswer(approval.id, decision, remember && { remember });
  };
  const tool = nokToolName(approval.toolName);
  const runs = tool === "Bash" || tool === "nok_terminal_run";
  const command = runs && typeof input?.command === "string" ? input.command : null;
  const typed = tool === "nok_terminal_write";
  const rule = command === null ? "" : alwaysAllowRule(command);
  const family = rule.startsWith(RULE_PREFIX) ? rule.slice(RULE_PREFIX.length) : null;
  const covered =
    action.kind === "edit" ? "edits" : family ? `“${family}”` : command ? "this command" : "this";
  useAnswerKeys(!answered, { onYes: () => answer("allow"), onNo: () => answer("deny") });

  const dir = action.target.slice(0, action.target.lastIndexOf("/"));
  const lines = editLines(approval.toolName, approval.input);
  return (
    <AskCard
      icon={toolIcons[action.kind]}
      tint={toolTints[action.kind]}
      title={typed ? "Type this in the terminal?" : titleOf(action)}
      description={
        action.description ??
        repoName ??
        (tool.startsWith("nok_terminal_") ? cwd : action.kind === "edit" ? dir : undefined)
      }
      aside={lines && approval.toolName !== "Write" && <LineCounts {...countLines(lines)} />}
      actions={
        <>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="quiet" size="icon-sm" />}
              disabled={answered}
              aria-label="More answers"
            >
              <Ellipsis className="size-4" strokeWidth={1.75} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto max-w-80">
              {approval.remember.includes("session") && (
                <DropdownMenuItem onClick={() => answer("allow", "session")}>
                  <span className="truncate">Always allow {covered} for this session</span>
                </DropdownMenuItem>
              )}
              {approval.remember.includes("repo") && (
                <DropdownMenuItem onClick={() => answer("allow", "repo")}>
                  <span className="truncate">Always allow {covered} in this repo</span>
                </DropdownMenuItem>
              )}
              {approval.remember.length > 0 && <DropdownMenuSeparator />}
              <DropdownMenuItem onClick={onStop}>Stop the agent</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="soft"
            disabled={answered}
            aria-keyshortcuts="Meta+Backspace"
            onClick={() => answer("deny")}
          >
            Decline <Keys id="deny" className="h-4 min-w-0 bg-transparent px-0" />
          </Button>
          <Button
            disabled={answered}
            aria-keyshortcuts="Meta+Enter"
            onClick={() => answer("allow")}
          >
            Approve{" "}
            <Keys id="allow" className="h-4 min-w-0 bg-transparent px-0 text-on-action/70" />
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
