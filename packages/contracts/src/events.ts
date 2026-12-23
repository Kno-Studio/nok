import { z } from "zod";
import { AgentId } from "./agent.ts";
import { Images } from "./attachments.ts";
import { AgentQuestion } from "./questions.ts";

export const Provider = AgentId;
export type Provider = z.infer<typeof Provider>;

const SessionStarted = z.object({
  type: z.literal("session_started"),
  provider: Provider,
  sessionId: z.string(),
});

const MessageDelta = z.object({
  type: z.literal("message_delta"),
  messageId: z.string(),
  text: z.string(),
});

const Message = z.object({
  type: z.literal("message"),
  messageId: z.string(),
  role: z.enum(["user", "assistant"]),
  text: z.string(),
  /** Images the user sent with it. */
  images: Images.optional(),
  /** Asked in an agent's message, to answer with the next one. */
  questions: z.array(AgentQuestion).optional(),
});

const ToolCall = z.object({
  type: z.literal("tool_call"),
  toolCallId: z.string(),
  name: z.string(),
  input: z.unknown(),
  parentToolUseId: z.string().nullable(),
});

const ToolResult = z.object({
  type: z.literal("tool_result"),
  toolCallId: z.string(),
  output: z.string(),
  isError: z.boolean(),
  denied: z.boolean(),
});

const ApprovalRequest = z.object({
  type: z.literal("approval_request"),
  requestId: z.string(),
  toolCallId: z.string(),
  name: z.string(),
  input: z.unknown(),
});

export const LineCount = z.object({
  additions: z.number().int().nonnegative(),
  deletions: z.number().int().nonnegative(),
});
export type LineCount = z.infer<typeof LineCount>;

const FileEdit = z.object({
  type: z.literal("file_edit"),
  toolCallId: z.string(),
  path: z.string().min(1),
  /** Only for a shell command's edits; an edit tool's own input shows its lines. */
  counts: LineCount.nullable().optional(),
});

const Usage = z.object({
  type: z.literal("usage"),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
});

export const LimitWindow = z.object({
  window: z.string().nullable(),
  usedPercent: z.number().min(0).max(100).nullable(),
  resetsAt: z.number().nullable(),
});
export type LimitWindow = z.infer<typeof LimitWindow>;

const RateLimit = z.object({
  type: z.literal("rate_limit"),
  status: z.enum(["allowed", "warning", "limited"]),
  ...LimitWindow.shape,
  /** Every window the agent reported, when it names more than the one above. */
  windows: z.array(LimitWindow).optional(),
});

export const PlanStep = z.object({
  text: z.string(),
  status: z.enum(["pending", "in_progress", "completed"]),
});
export type PlanStep = z.infer<typeof PlanStep>;

const Plan = z.object({
  type: z.literal("plan"),
  toolCallId: z.string(),
  steps: z.array(PlanStep),
});

const AgentError = z.object({
  type: z.literal("error"),
  message: z.string(),
});

const Done = z.object({
  type: z.literal("done"),
  reason: z.enum(["completed", "interrupted", "failed"]),
  /** Where the agent's session stands after this turn, if a new one can branch off from there. */
  checkpoint: z.string().optional(),
});

export const AgentEvent = z.discriminatedUnion("type", [
  SessionStarted,
  MessageDelta,
  Message,
  ToolCall,
  ToolResult,
  ApprovalRequest,
  FileEdit,
  Usage,
  RateLimit,
  Plan,
  AgentError,
  Done,
]);
export type AgentEvent = z.infer<typeof AgentEvent>;
