import { z } from "zod";

/** Agents Nok can drive. V0 ships Claude Code only. */
export const Provider = z.enum(["claude"]);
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
  /** Set when a subagent made the call: the tool call that started that subagent. */
  parentToolUseId: z.string().nullable(),
});

const ToolResult = z.object({
  type: z.literal("tool_result"),
  toolCallId: z.string(),
  output: z.string(),
  isError: z.boolean(),
  /** True when the call never ran because permission was refused. */
  denied: z.boolean(),
});

const ApprovalRequest = z.object({
  type: z.literal("approval_request"),
  requestId: z.string(),
  toolCallId: z.string(),
  name: z.string(),
  input: z.unknown(),
});

/** A tool call that changed a file finished. `path` is absolute, as the agent wrote it. */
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

const AgentError = z.object({
  type: z.literal("error"),
  message: z.string(),
});

const Done = z.object({
  type: z.literal("done"),
  reason: z.enum(["completed", "interrupted", "failed"]),
});

/**
 * The one normalised event type the orchestrator sees.
 * Each adapter turns its provider's stream into these; nothing provider-specific leaks past it.
 */
export const AgentEvent = z.discriminatedUnion("type", [
  SessionStarted,
  MessageDelta,
  Message,
  ToolCall,
  ToolResult,
  ApprovalRequest,
  FileEdit,
  Usage,
  AgentError,
  Done,
]);
export type AgentEvent = z.infer<typeof AgentEvent>;
