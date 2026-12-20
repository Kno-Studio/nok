import type { AgentEvent } from "@nok/contracts";
import {
  AssistantMessage,
  InitMessage,
  PermissionDeniedMessage,
  ResultMessage,
  TextDeltaEvent,
  UserMessage,
} from "./stream-schema.ts";

/** Tool output beyond this is cut; the transcript shows a summary, not whole files. */
const MAX_TOOL_OUTPUT = 20_000;

export interface NormalizerStats {
  /** Lines that were valid JSON but not a message Nok reads (hooks, status, rate limits...). */
  ignored: number;
  /** Lines that were not JSON at all. */
  invalid: number;
}

function toolOutputText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) =>
      part && typeof part === "object" && "text" in part && typeof part.text === "string"
        ? part.text
        : "",
    )
    .filter(Boolean)
    .join("\n");
}

function truncate(text: string): string {
  return text.length > MAX_TOOL_OUTPUT ? `${text.slice(0, MAX_TOOL_OUTPUT)}\n…` : text;
}

/**
 * Turns Claude Code stream-json lines into Nok's normalised events. One normaliser per turn.
 * Claude-specific shapes end here; the orchestrator only ever sees AgentEvent.
 */
/** Claude's file-editing tools and where each names its file. */
const EDIT_TOOLS: Record<string, string> = {
  Edit: "file_path",
  MultiEdit: "file_path",
  Write: "file_path",
  NotebookEdit: "notebook_path",
};

function editedPath(tool: string, input: unknown): string | undefined {
  const key = EDIT_TOOLS[tool];
  if (!key || typeof input !== "object" || input === null) return undefined;
  const value = (input as Record<string, unknown>)[key];
  return typeof value === "string" && value ? value : undefined;
}

export function createClaudeNormalizer() {
  const stats: NormalizerStats = { ignored: 0, invalid: 0 };
  const denied = new Set<string>();
  /** Edit tool calls still running → the file they change. */
  const editing = new Map<string, string>();
  /** Claude emits one assistant message per content block, all with the same message id. */
  const finalText = new Map<string, string>();

  function fromAssistant(msg: AssistantMessage): AgentEvent[] {
    const events: AgentEvent[] = [];
    const parentToolUseId = msg.parent_tool_use_id ?? null;
    for (const block of msg.message.content) {
      if (block.type === "tool_use" && "id" in block) {
        const path = editedPath(block.name as string, block.input);
        if (path) editing.set(block.id as string, path);
        events.push({
          type: "tool_call",
          toolCallId: block.id as string,
          name: block.name as string,
          input: block.input,
          parentToolUseId,
        });
      } else if (block.type === "text" && "text" in block && parentToolUseId === null) {
        const id = msg.message.id;
        const previous = finalText.get(id);
        const text = previous ? `${previous}\n\n${block.text as string}` : (block.text as string);
        finalText.set(id, text);
        events.push({ type: "message", messageId: id, role: "assistant", text });
      }
    }
    return events;
  }

  function fromUser(msg: UserMessage): AgentEvent[] {
    if (typeof msg.message.content === "string") return [];
    for (const meta of msg.tool_result_meta ?? []) {
      if (meta.permission_decision?.decision === "reject") denied.add(meta.id);
    }
    const events: AgentEvent[] = [];
    for (const block of msg.message.content) {
      if (block.type !== "tool_result" || !("tool_use_id" in block)) continue;
      const toolCallId = block.tool_use_id as string;
      events.push({
        type: "tool_result",
        toolCallId,
        output: truncate(toolOutputText(block.content)),
        isError: block.is_error === true,
        denied: denied.has(toolCallId),
      });
      const path = editing.get(toolCallId);
      editing.delete(toolCallId);
      if (path && block.is_error !== true && !denied.has(toolCallId)) {
        events.push({ type: "file_edit", toolCallId, path });
      }
    }
    return events;
  }

  function fromResult(msg: ResultMessage): AgentEvent[] {
    const usage = msg.usage;
    const events: AgentEvent[] = [];
    if (usage) {
      events.push({
        type: "usage",
        inputTokens:
          (usage.input_tokens ?? 0) +
          (usage.cache_creation_input_tokens ?? 0) +
          (usage.cache_read_input_tokens ?? 0),
        outputTokens: usage.output_tokens ?? 0,
      });
    }
    const interrupted = /interrupt|abort|cancel/i.test(msg.terminal_reason ?? "");
    if (msg.is_error && !interrupted) {
      events.push({ type: "error", message: msg.result ?? `Claude stopped: ${msg.subtype}.` });
    }
    events.push({
      type: "done",
      reason: interrupted ? "interrupted" : msg.is_error ? "failed" : "completed",
    });
    return events;
  }

  function push(line: string): AgentEvent[] {
    let data: unknown;
    try {
      data = JSON.parse(line);
    } catch {
      stats.invalid += 1;
      return [];
    }

    const init = InitMessage.safeParse(data);
    if (init.success) {
      return [{ type: "session_started", provider: "claude", sessionId: init.data.session_id }];
    }
    const denial = PermissionDeniedMessage.safeParse(data);
    if (denial.success) {
      denied.add(denial.data.tool_use_id);
      return [];
    }
    const delta = TextDeltaEvent.safeParse(data);
    if (delta.success) {
      if (delta.data.parent_tool_use_id) return [];
      return [
        {
          type: "message_delta",
          messageId: delta.data.api_message_id,
          text: delta.data.event.delta.text,
        },
      ];
    }
    const assistant = AssistantMessage.safeParse(data);
    if (assistant.success) return fromAssistant(assistant.data);
    const user = UserMessage.safeParse(data);
    if (user.success) return fromUser(user.data);
    const result = ResultMessage.safeParse(data);
    if (result.success) return fromResult(result.data);

    stats.ignored += 1;
    return [];
  }

  return { push, stats };
}
