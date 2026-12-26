/** The parts of the Agent Client Protocol (v1) Nok reads. Unknown fields and updates pass by. */
import { z } from "zod";

const ContentBlock = z.looseObject({ type: z.string(), text: z.string().optional() });

export const ToolContent = z.union([
  z.object({
    type: z.literal("diff"),
    path: z.string().min(1),
    newText: z.string(),
    oldText: z.string().nullish(),
  }),
  z.object({ type: z.literal("content"), content: ContentBlock }),
  z.looseObject({ type: z.string() }),
]);
export type ToolContent = z.infer<typeof ToolContent>;

export const ToolCall = z.object({
  toolCallId: z.string().min(1),
  /** Not in the protocol, but some agents send the tool's own name. */
  name: z.string().nullish(),
  title: z.string().nullish(),
  kind: z.string().nullish(),
  status: z.string().nullish(),
  locations: z.array(z.object({ path: z.string() })).nullish(),
  rawInput: z.unknown().optional(),
  rawOutput: z.unknown().optional(),
  content: z.array(ToolContent).nullish(),
  _meta: z.unknown().optional(),
});
export type ToolCall = z.infer<typeof ToolCall>;

export const Update = z.discriminatedUnion("sessionUpdate", [
  z.object({
    sessionUpdate: z.literal("agent_message_chunk"),
    messageId: z.string().nullish(),
    content: ContentBlock,
  }),
  ToolCall.extend({ sessionUpdate: z.literal("tool_call") }),
  ToolCall.extend({ sessionUpdate: z.literal("tool_call_update") }),
  z.object({
    sessionUpdate: z.literal("plan"),
    entries: z.array(z.object({ content: z.string(), status: z.string() })),
  }),
]);
export type Update = z.infer<typeof Update>;

export const SessionUpdate = z.object({ sessionId: z.string(), update: z.unknown() });

export const PermissionAsk = z.object({
  sessionId: z.string(),
  toolCall: ToolCall,
  options: z.array(
    z.object({ optionId: z.string(), kind: z.string(), name: z.string().default("") }),
  ),
});

export type PermissionAsk = z.infer<typeof PermissionAsk>;

export const Opened = z.object({
  sessionId: z.string().min(1).optional(),
  models: z.object({ currentModelId: z.string() }).nullish(),
  modes: z
    .object({ currentModeId: z.string(), availableModes: z.array(z.object({ id: z.string() })) })
    .nullish(),
});

export const PromptReply = z.object({
  stopReason: z.string(),
  usage: z
    .object({
      inputTokens: z.number(),
      outputTokens: z.number(),
      cachedReadTokens: z.number().nullish(),
      cachedWriteTokens: z.number().nullish(),
    })
    .nullish(),
  _meta: z.unknown().optional(),
});
export type Opened = z.infer<typeof Opened>;
