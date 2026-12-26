import { z } from "zod";

/** One question an agent asks, with the answers it suggests. */
export const AgentQuestion = z.object({
  id: z.string().min(1),
  header: z.string(),
  question: z.string(),
  options: z.array(z.object({ label: z.string(), description: z.string() })),
  multiple: z.boolean(),
  /** The answer is typed unseen and never saved. */
  secret: z.boolean(),
});
export type AgentQuestion = z.infer<typeof AgentQuestion>;

/** The chosen or typed answers, by question id. */
export const QuestionAnswers = z.record(z.string(), z.array(z.string().max(10_000)));
export type QuestionAnswers = z.infer<typeof QuestionAnswers>;
