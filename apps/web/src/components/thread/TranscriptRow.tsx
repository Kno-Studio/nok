import type { ApprovalReply, TranscriptItem } from "@nok/client-runtime";
import {
  type AgentQuestion,
  type ApprovalDecision,
  agentApp,
  agentName,
  type PlanStep,
} from "@nok/contracts";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { answersAsMessage } from "@/lib/questions";
import { age } from "@/lib/time";
import type { RepoScope } from "@/lib/tool-summary";
import { ApprovalRow } from "./ApprovalRow";
import { RunContext } from "./CodeActions";
import { Markdown } from "./Markdown";
import { PlanBlock } from "./PlanBlock";
import { QuestionCard } from "./QuestionCard";
import { ToolCall } from "./ToolCall";
import { type MessageActions, UserMessage } from "./UserMessage";

export type AnswerApproval = (
  approvalId: string,
  decision: ApprovalDecision,
  reply?: ApprovalReply,
) => void;

interface TranscriptRowProps {
  item: TranscriptItem;
  plan: PlanStep[] | null;
  repos?: RepoScope;
  actions?: MessageActions;
  running: boolean;
  /** The last message the user sent. */
  latest: boolean;
  /** Questions the agent stopped on, still to answer. */
  asking: AgentQuestion[] | null;
  onAnswer: AnswerApproval;
  onReply: (text: string) => void;
  onStop: () => void;
}

/** One entry of a thread. */
export function TranscriptRow({
  item,
  plan,
  repos,
  actions,
  running,
  latest,
  asking,
  onAnswer,
  onReply,
  onStop,
}: TranscriptRowProps) {
  switch (item.kind) {
    case "user":
      return <UserMessage item={item} actions={actions} running={running} latest={latest} />;
    case "assistant":
      if (asking && item.questions === asking) {
        return (
          <QuestionCard
            questions={asking}
            onAnswer={(answers) => onReply(answersAsMessage(asking, answers))}
          />
        );
      }
      return (
        <div className="flex flex-col gap-3 text-base text-fg">
          {/* A command still being written isn't one to run yet. */}
          <RunContext value={(!item.streaming && actions?.run) || null}>
            <Markdown text={item.text} />
          </RunContext>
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
    case "approval": {
      const { id, questions } = item.approval;
      return questions ? (
        <QuestionCard
          questions={questions}
          onAnswer={(answers) => onAnswer(id, "allow", { answers })}
          onSkip={() => onAnswer(id, "deny")}
        />
      ) : (
        <ApprovalRow approval={item.approval} repos={repos} onAnswer={onAnswer} onStop={onStop} />
      );
    }
    case "reply":
      return (
        <NoticeRow tone="quiet">
          {item.declined ? "You declined" : "You answered"}: {item.text}
        </NoticeRow>
      );
    case "error":
      return <NoticeRow tone="danger">{item.message}</NoticeRow>;
    case "resumed":
      return (
        <NoticeRow tone="quiet">
          Resumed from {agentApp(item.agent)} · {age(item.updatedAt)} ago. Earlier messages stay
          there.
        </NoticeRow>
      );
    case "switched":
      return (
        <NoticeRow tone="quiet">
          Switched to {agentName(item.agent)}. It starts a new session with a summary of this thread
          from {agentName(item.from)}.
        </NoticeRow>
      );
    case "plan":
      return plan ? <PlanBlock steps={plan} /> : null;
    default:
      return null;
  }
}
