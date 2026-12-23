import type { AgentQuestion, QuestionAnswers } from "@nok/contracts";

/** Answers as a message, for an agent that ended its turn on its questions. */
export function answersAsMessage(questions: AgentQuestion[], answers: QuestionAnswers): string {
  const said = (q: AgentQuestion) => answers[q.id]?.join(", ") ?? "";
  if (questions.length === 1 && questions[0]) return said(questions[0]);
  return questions.map((q) => `${q.question} ${said(q)}`).join("\n");
}

/** What typing a reply in the composer means while `questions` wait: an answer, if there's one. */
export function typedAnswer(questions: AgentQuestion[], text: string): QuestionAnswers | null {
  const [only, ...others] = questions;
  return only && others.length === 0 && !only.secret ? { [only.id]: [text] } : null;
}
