import type { AgentQuestion, QuestionAnswers } from "@nok/contracts";
import { z } from "zod";
import { QUESTION_TOOL } from "../../permissions/questions.ts";
import type { ApprovalRequest } from "../types.ts";

const Asked = z.looseObject({
  questions: z
    .array(
      z.looseObject({
        question: z.string(),
        header: z.string().default(""),
        options: z
          .array(z.looseObject({ label: z.string(), description: z.string().default("") }))
          .default([]),
        multiSelect: z.boolean().default(false),
      }),
    )
    .min(1),
});

export function questionsOf(toolName: string, input: unknown): AgentQuestion[] | undefined {
  if (toolName !== QUESTION_TOOL) return undefined;
  return Asked.safeParse(input).data?.questions.map((q, i) => ({
    id: `q${i}`,
    header: q.header,
    question: q.question,
    options: q.options.map(({ label, description }) => ({ label, description })),
    multiple: q.multiSelect,
    secret: false,
  }));
}

/** Claude takes the answers as part of the tool's input, by the question's text. */
export function answered({ input, questions }: ApprovalRequest, answers?: QuestionAnswers) {
  if (!questions || !answers) return undefined;
  return {
    ...(input as Record<string, unknown>),
    answers: Object.fromEntries(
      questions.flatMap((q) =>
        answers[q.id]?.length ? [[q.question, answers[q.id]?.join(", ")]] : [],
      ),
    ),
  };
}
