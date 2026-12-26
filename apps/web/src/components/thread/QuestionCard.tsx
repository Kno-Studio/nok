import type { AgentQuestion, QuestionAnswers } from "@nok/contracts";
import { AskCard } from "@nok/ui/components/ask-card";
import { Button } from "@nok/ui/components/button";
import { ChoiceList } from "@nok/ui/components/choice-list";
import { Input } from "@nok/ui/components/input";
import { MessageCircleQuestion } from "lucide-react";
import { useState } from "react";
import { useAnswerKeys } from "@/hooks/useAnswerKeys";
import { Keys } from "@/shortcuts/Keys";

interface QuestionCardProps {
  questions: AgentQuestion[];
  onAnswer: (answers: QuestionAnswers) => void;
  /** Missing when the agent has stopped to wait: there's nothing to go on with. */
  onSkip?: () => void;
}

/** What the agent wants to know: pick from its options, or write your own answer. */
export function QuestionCard({ questions, onAnswer, onSkip }: QuestionCardProps) {
  const [picked, setPicked] = useState<QuestionAnswers>({});
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);

  const answerTo = (q: AgentQuestion) => {
    const own = q.secret ? typed[q.id] : typed[q.id]?.trim();
    const chosen = picked[q.id] ?? [];
    if (!own) return chosen;
    return q.multiple ? [...chosen, own] : [own];
  };
  const complete = questions.every((q) => answerTo(q).length > 0);
  const submit = () => {
    if (!complete || sent) return;
    setSent(true);
    onAnswer(Object.fromEntries(questions.map((q) => [q.id, answerTo(q)])));
  };
  const skip = () => {
    setSent(true);
    onSkip?.();
  };
  useAnswerKeys(!sent, { onYes: submit, onNo: onSkip && skip });

  const [first] = questions;
  const single = questions.length === 1;
  return (
    <AskCard
      icon={MessageCircleQuestion}
      title={
        (single && first?.header) || (single ? "A question for you" : "Some questions for you")
      }
      actions={
        <>
          {onSkip && (
            <Button
              variant="soft"
              disabled={sent}
              aria-keyshortcuts="Meta+Backspace"
              onClick={skip}
            >
              Skip <Keys id="deny" className="h-4 min-w-0 bg-transparent px-0" />
            </Button>
          )}
          <Button disabled={sent || !complete} aria-keyshortcuts="Meta+Enter" onClick={submit}>
            Answer <Keys id="allow" className="h-4 min-w-0 bg-transparent px-0 text-on-action/70" />
          </Button>
        </>
      }
    >
      {questions.map((q) => (
        <div key={q.id} className="flex flex-col gap-2">
          <p className="text-base whitespace-pre-wrap text-fg">{q.question}</p>
          {q.options.length > 0 && (
            <ChoiceList
              label={q.question}
              multiple={q.multiple}
              disabled={sent}
              options={q.options.map((o) => ({
                id: o.label,
                label: o.label,
                hint: o.description,
              }))}
              value={!q.multiple && typed[q.id]?.trim() ? [] : (picked[q.id] ?? [])}
              onChange={(labels) => {
                setPicked({ ...picked, [q.id]: labels });
                if (!q.multiple) setTyped({ ...typed, [q.id]: "" });
              }}
            />
          )}
          <Input
            type={q.secret ? "password" : "text"}
            autoComplete="off"
            aria-label={`Your own answer to: ${q.question}`}
            placeholder={q.options.length > 0 ? "Or write your own answer" : "Your answer"}
            disabled={sent}
            value={typed[q.id] ?? ""}
            onChange={(e) => setTyped({ ...typed, [q.id]: e.target.value })}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault();
              submit();
            }}
          />
        </div>
      ))}
    </AskCard>
  );
}
