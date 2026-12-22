import type { AgentEvent } from "@nok/contracts";
import type { ApprovalRequest, SubagentHandle, TurnInput } from "../types.ts";
import { createClaudeNormalizer } from "./normalize.ts";
import {
  AgentTaskStarted,
  HANDBACK_TOOL,
  HandbackInput,
  NestedMessage,
  TaskNotification,
} from "./stream-schema.ts";

interface Run {
  handle: SubagentHandle;
  normalizer: ReturnType<typeof createClaudeNormalizer>;
  working: boolean;
  /** Whether its latest step was a reply, so the final report isn't shown twice. */
  replied: boolean;
  handbacks: Set<string>;
}

/** Shows a handed-back report as the reply it is, without the tool call around it. */
function unwrapHandback(run: Run, event: AgentEvent): AgentEvent | null {
  if (event.type === "tool_result" && run.handbacks.has(event.toolCallId)) return null;
  if (event.type !== "tool_call" || event.name !== HANDBACK_TOOL) return event;
  const input = HandbackInput.safeParse(event.input);
  if (!input.success) return event;
  run.handbacks.add(event.toolCallId);
  return {
    type: "message",
    messageId: `${event.toolCallId}-report`,
    role: "assistant",
    text: input.data.message,
  };
}

/**
 * Follows the sub-agents Claude starts. Their messages come in Claude's own stream, marked with
 * the call that started them. Claude can't stop just one, so they have no stop.
 */
export function createClaudeSubagents(startSubagent: TurnInput["startSubagent"]) {
  const byTask = new Map<string, Run>();
  const byCall = new Map<string, Run>();
  const toolOwners = new Map<string, Run>();

  function started(task: AgentTaskStarted) {
    if (!startSubagent) return;
    const title = task.description?.trim() || "Sub-agent";
    const prompt = task.prompt?.trim() || title;
    let run = byTask.get(task.task_id);
    if (run) {
      if (!run.working) run.handle.begin(prompt);
      run.working = true;
      run.replied = false;
    } else {
      run = {
        handle: startSubagent({ toolCallId: task.tool_use_id, title, prompt }),
        normalizer: createClaudeNormalizer(),
        working: true,
        replied: false,
        handbacks: new Set(),
      };
      byTask.set(task.task_id, run);
    }
    byCall.set(task.tool_use_id, run);
  }

  function ended(run: Run, { task_id, status, summary }: TaskNotification) {
    if (!run.working) return;
    run.working = false;
    const failed = status === "failed";
    if (summary && failed) run.handle.push({ type: "error", message: summary });
    else if (summary && !run.replied) {
      run.handle.push({
        type: "message",
        messageId: `${task_id}-report`,
        role: "assistant",
        text: summary,
      });
    }
    const reason = failed ? "failed" : status === "completed" ? "completed" : "interrupted";
    run.handle.push({ type: "done", reason });
  }

  return {
    /** True when the line belongs to a sub-agent, and so not to the main thread. */
    push(line: string): boolean {
      let data: unknown;
      try {
        data = JSON.parse(line);
      } catch {
        return false;
      }
      const start = AgentTaskStarted.safeParse(data);
      if (start.success) {
        started(start.data);
        return true;
      }
      const end = TaskNotification.safeParse(data);
      if (end.success) {
        const run = byTask.get(end.data.task_id);
        if (run) ended(run, end.data);
        return run !== undefined;
      }
      const nested = NestedMessage.safeParse(data);
      const run = nested.success ? byCall.get(nested.data.parent_tool_use_id) : undefined;
      if (!nested.success || !run) return false;
      for (const raw of run.normalizer.pushMessage({
        ...nested.data,
        parent_tool_use_id: null,
      })) {
        const event = unwrapHandback(run, raw);
        if (!event) continue;
        if (event.type === "tool_call") toolOwners.set(event.toolCallId, run);
        if (event.type === "tool_call" || event.type === "message") {
          run.replied = event.type === "message";
        }
        run.handle.push(event);
      }
      return true;
    },
    /** Who answers a request: the sub-agent whose tool call it is, if any. */
    approver: ({ toolCallId }: ApprovalRequest) =>
      toolCallId ? toolOwners.get(toolCallId)?.handle.requestApproval : undefined,
    /** Claude has exited, and its sub-agents with it. */
    close() {
      for (const run of byTask.values()) {
        if (run.working) run.handle.push({ type: "done", reason: "interrupted" });
        run.working = false;
      }
    },
  };
}
