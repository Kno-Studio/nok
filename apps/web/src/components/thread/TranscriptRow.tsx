import type { TranscriptItem } from "@nok/client-runtime";
import { AGENT_NAMES, type ApprovalDecision, type PlanStep } from "@nok/contracts";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { AGENT_APPS } from "@/lib/agents";
import { age } from "@/lib/time";
import type { RepoScope } from "@/lib/tool-summary";
import { ApprovalRow } from "./ApprovalRow";
import { Markdown } from "./Markdown";
import { MessageImages } from "./MessageImages";
import { PlanBlock } from "./PlanBlock";
import { ToolCall } from "./ToolCall";

interface TranscriptRowProps {
  item: TranscriptItem;
  plan: PlanStep[] | null;
  repos?: RepoScope;
  onAnswer: (approvalId: string, decision: ApprovalDecision, always?: boolean) => void;
}

/** One entry of a thread. */
export function TranscriptRow({ item, plan, repos, onAnswer }: TranscriptRowProps) {
  switch (item.kind) {
    case "user":
      return (
        <div data-turn className="flex max-w-[85%] flex-col items-end gap-2 self-end">
          <MessageImages ids={item.images} />
          {item.text && (
            <div className="rounded-row bg-raised px-3 py-2 text-base whitespace-pre-wrap text-fg">
              {item.text}
            </div>
          )}
        </div>
      );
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
