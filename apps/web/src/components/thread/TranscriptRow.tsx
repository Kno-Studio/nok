import type { TranscriptItem } from "@nok/client-runtime";
import { AGENT_NAMES, type ApprovalDecision, type PlanStep } from "@nok/contracts";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { AGENT_APPS } from "@/lib/agents";
import { age } from "@/lib/time";
import type { RepoScope } from "@/lib/tool-summary";
import { ApprovalRow } from "./ApprovalRow";
import { Markdown } from "./Markdown";
import { PlanBlock } from "./PlanBlock";
import { ToolCall } from "./ToolCall";
import { type MessageActions, UserMessage } from "./UserMessage";

interface TranscriptRowProps {
  item: TranscriptItem;
  plan: PlanStep[] | null;
  repos?: RepoScope;
  actions?: MessageActions;
  running: boolean;
  /** The last message the user sent. */
  latest: boolean;
  onAnswer: (approvalId: string, decision: ApprovalDecision, always?: boolean) => void;
}

/** One entry of a thread. */
export function TranscriptRow({
  item,
  plan,
  repos,
  actions,
  running,
  latest,
  onAnswer,
}: TranscriptRowProps) {
  switch (item.kind) {
    case "user":
      return <UserMessage item={item} actions={actions} running={running} latest={latest} />;
    case "assistant":
      return (
        <div className="flex flex-col gap-3 text-base text-fg">
          <Markdown text={item.text} />
          {item.streaming && (
            <span aria-hidden="true" className="inline-block h-4 w-1.5 animate-pulse bg-ink" />
          )}
        </div>
      );
    case "tools":
      if (item.calls.length === 0) return null;
      return (
        <div className="flex flex-col">
          {item.calls.map((call) => (
            <ToolCall key={call.id} call={call} repos={repos} />
          ))}
        </div>
      );
    case "approval":
      return <ApprovalRow approval={item.approval} repos={repos} onAnswer={onAnswer} />;
    case "error":
      return <NoticeRow tone="danger">{item.message}</NoticeRow>;
    case "resumed":
      return (
        <NoticeRow tone="quiet">
          Resumed from {AGENT_APPS[item.agent]} · {age(item.updatedAt)} ago. Earlier messages stay
          there.
        </NoticeRow>
      );
    case "switched":
      return (
        <NoticeRow tone="quiet">
          Switched to {AGENT_NAMES[item.agent]}. It starts a new session with a summary of this
          thread from {AGENT_NAMES[item.from]}.
        </NoticeRow>
      );
    case "plan":
      return plan ? <PlanBlock steps={plan} /> : null;
    default:
      return null;
  }
}
