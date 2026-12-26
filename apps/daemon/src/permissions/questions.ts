import type { AgentQuestion, QuestionAnswers } from "@nok/contracts";

/** The name every agent's questions go by, after Claude's tool for them. */
export const QUESTION_TOOL = "AskUserQuestion";

/** The answers as one line for the transcript, without the secret ones. */
export const answersText = (questions: AgentQuestion[], answers: QuestionAnswers): string =>
  questions
    .filter((q) => !q.secret && answers[q.id]?.length)
    .map((q) => answers[q.id]?.join(", "))
    .join(" · ");
