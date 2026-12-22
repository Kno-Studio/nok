import { z } from "zod";

/**
 * The parts of Claude Code's stream-json output Nok reads. Objects are loose:
 * extra fields pass through, and message types not listed here are ignored, so a
 * CLI update that adds fields or events doesn't break the adapter.
 */

const ParentToolUseId = z.string().nullable().optional();

export const InitMessage = z.looseObject({
  type: z.literal("system"),
  subtype: z.literal("init"),
  session_id: z.string(),
});

export const PermissionDeniedMessage = z.looseObject({
  type: z.literal("system"),
  subtype: z.literal("permission_denied"),
  tool_use_id: z.string(),
});

export const TextDeltaEvent = z.looseObject({
  type: z.literal("stream_event"),
  api_message_id: z.string(),
  parent_tool_use_id: ParentToolUseId,
  event: z.looseObject({
    type: z.literal("content_block_delta"),
    delta: z.looseObject({ type: z.literal("text_delta"), text: z.string() }),
  }),
});

const TextBlock = z.looseObject({ type: z.literal("text"), text: z.string() });
const ToolUseBlock = z.looseObject({
  type: z.literal("tool_use"),
  id: z.string(),
  name: z.string(),
  input: z.unknown(),
});
const OtherBlock = z.looseObject({ type: z.string() });

export const AssistantMessage = z.looseObject({
  type: z.literal("assistant"),
  uuid: z.string().optional(),
  parent_tool_use_id: ParentToolUseId,
  message: z.looseObject({
    id: z.string(),
    content: z.array(z.union([TextBlock, ToolUseBlock, OtherBlock])),
  }),
});

const ToolResultBlock = z.looseObject({
  type: z.literal("tool_result"),
  tool_use_id: z.string(),
  content: z.union([z.string(), z.array(z.looseObject({ type: z.string() }))]).optional(),
  is_error: z.boolean().nullable().optional(),
});

export const UserMessage = z.looseObject({
  type: z.literal("user"),
  message: z.looseObject({
    content: z.union([z.string(), z.array(z.union([ToolResultBlock, OtherBlock]))]),
  }),
  tool_result_meta: z
    .array(
      z.looseObject({
        id: z.string(),
        permission_decision: z.looseObject({ decision: z.string() }).optional(),
      }),
    )
    .optional(),
});

export const ResultMessage = z.looseObject({
  type: z.literal("result"),
  subtype: z.string(),
  is_error: z.boolean(),
  result: z.string().optional(),
  terminal_reason: z.string().optional(),
  usage: z
    .looseObject({
      input_tokens: z.number().optional(),
      cache_creation_input_tokens: z.number().optional(),
      cache_read_input_tokens: z.number().optional(),
      output_tokens: z.number().optional(),
    })
    .optional(),
});

export const RateLimitMessage = z.looseObject({
  type: z.literal("rate_limit_event"),
  rate_limit_info: z.looseObject({
    status: z.string(),
    resetsAt: z.number().optional(),
    rateLimitType: z.string().optional(),
    utilization: z.number().optional(),
    // Where newer versions put it, by window type.
    unifiedWindows: z
      .record(
        z.string(),
        z.looseObject({ utilization: z.number().optional(), resetsAt: z.number().optional() }),
      )
      .optional(),
  }),
});

/** Sent whenever the set of running background tasks changes. */
export const BackgroundTasks = z.looseObject({
  type: z.literal("system"),
  subtype: z.literal("background_tasks_changed"),
  tasks: z.array(z.looseObject({ task_id: z.string(), task_type: z.string().optional() })),
});

/** The result of a turn Claude started by itself, to report on a background task. */
export const TaskReport = z.looseObject({
  type: z.literal("result"),
  origin: z.looseObject({ kind: z.literal("task-notification") }),
});

export const ControlResponse = z.looseObject({
  type: z.literal("control_response"),
  response: z.looseObject({ subtype: z.string(), request_id: z.string() }),
});

export const TaskNotification = z.looseObject({
  type: z.literal("system"),
  subtype: z.literal("task_notification"),
  task_id: z.string(),
  status: z.string().optional(),
  summary: z.string().optional(),
});

/** A sub-agent starting work. Background commands send this too, with another task type. */
export const AgentTaskStarted = z.looseObject({
  type: z.literal("system"),
  subtype: z.literal("task_started"),
  task_type: z.literal("local_agent"),
  task_id: z.string(),
  tool_use_id: z.string(),
  description: z.string().optional(),
  prompt: z.string().optional(),
});

/** A message from inside a sub-agent. */
export const NestedMessage = z.looseObject({ parent_tool_use_id: z.string() });

/** How a sub-agent may give its report: through this tool, not as a reply. */
export const HANDBACK_TOOL = "SubagentHandback";
export const HandbackInput = z.looseObject({ message: z.string().trim().min(1) });

export const TodoWriteInput = z.looseObject({
  todos: z.array(
    z.looseObject({
      content: z.string(),
      status: z.enum(["pending", "in_progress", "completed"]),
    }),
  ),
});

export type AgentTaskStarted = z.infer<typeof AgentTaskStarted>;
export type TaskNotification = z.infer<typeof TaskNotification>;
export type AssistantMessage = z.infer<typeof AssistantMessage>;
export type UserMessage = z.infer<typeof UserMessage>;
export type ResultMessage = z.infer<typeof ResultMessage>;
export type RateLimitMessage = z.infer<typeof RateLimitMessage>;
