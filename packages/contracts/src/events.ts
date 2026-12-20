import { z } from "zod";
import { AgentId } from "./agent.ts";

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

const FileEdit = z.object({
  type: z.literal("file_edit"),
  toolCallId: z.string(),
  path: z.string().min(1),
});

const Usage = z.object({
  type: z.literal("usage"),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
});

const RateLimit = z.object({
  type: z.literal("rate_limit"),
  status: z.enum(["allowed", "warning", "limited"]),
  window: z.string().nullable(),
  usedPercent: z.number().min(0).max(100).nullable(),
  resetsAt: z.number().nullable(),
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
