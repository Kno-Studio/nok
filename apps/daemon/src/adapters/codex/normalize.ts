import { isAbsolute, resolve } from "node:path";
import type { AgentEvent, PlanStep } from "@nok/contracts";
import { innerCommand } from "./command.ts";
import {
  type Change,
  ErrorNote,
  Item,
  ItemNotification,
  MessageDelta,
  PlanUpdated,
  RateLimits,
  TokenUsage,
  TurnCompleted,
} from "./schema.ts";

/** Codex tool calls use the names Nok's transcript already knows. */
export const COMMAND_TOOL = "Bash";
export const PATCH_TOOL = "ApplyPatch";

export const BACKGROUND_OUTPUT = "Still running in the background. See the Terminal tab.";

const PLAN_STATUS: Record<string, PlanStep["status"]> = {
  pending: "pending",
  inProgress: "in_progress",
  completed: "completed",
};

const DONE: Record<string, "completed" | "interrupted" | "failed"> = {
  completed: "completed",
  interrupted: "interrupted",
  failed: "failed",
};

function windowName(mins: number | null | undefined): string | null {
  if (!mins) return null;
  if (mins === 10_080) return "weekly";
  if (mins % 60 === 0 && mins < 1_440) return `${mins / 60}-hour`;
  if (mins % 1_440 === 0) return `${mins / 1_440}-day`;
  return `${mins}-minute`;
}

export function rateLimit(limits: RateLimits): AgentEvent {
  const windows = [limits.primary, limits.secondary]
    .filter((w) => w != null)
    .map((w) => ({
      window: windowName(w.windowDurationMins),
      usedPercent: Math.min(100, Math.max(0, w.usedPercent)),
      resetsAt: w.resetsAt ? w.resetsAt * 1000 : null,
    }));
  const top = windows.reduce<(typeof windows)[number] | undefined>(
    (a, w) => (!a || w.usedPercent > a.usedPercent ? w : a),
    undefined,
  );
  const used = top?.usedPercent ?? null;
  const limited = Boolean(limits.rateLimitReachedType) || used === 100;
  return {
    type: "rate_limit",
    status: limited ? "limited" : used !== null && used >= 80 ? "warning" : "allowed",
    window: top?.window ?? null,
    usedPercent: used,
    resetsAt: top?.resetsAt ?? null,
    windows,
  };
}

const LIMIT_ERRORS = new Set(["usageLimitExceeded", "rateLimitExceeded"]);

export function patchInput(changes: Change[], cwd: string) {
  const files = changes.map((c) => ({
    path: isAbsolute(c.path) ? c.path : resolve(cwd, c.path),
    kind: c.kind.type,
    diff: c.diff ?? "",
  }));
  return { file_path: files[0]?.path ?? "", changes: files };
}

function mcpOutput(item: Extract<Item, { type: "mcpToolCall" }>): string {
  if (item.error) return item.error.message;
  return (item.result?.content ?? [])
    .map((part) => {
      const { type, text } = (part ?? {}) as { type?: unknown; text?: unknown };
      if (type === "image") return "[image]";
      return typeof text === "string" ? text : JSON.stringify(part);
    })
    .join("\n");
}

/** "/root/check_auth" → "Check auth". */
export function subagentTitle(agentPath: string): string {
  const name = (agentPath.split("/").at(-1) ?? "").replace(/[_-]+/g, " ").trim();
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : "Sub-agent";
}

function started(item: Item, cwd: string): AgentEvent[] {
  const call = (name: string, input: unknown): AgentEvent[] => [
    { type: "tool_call", toolCallId: item.id, name, input, parentToolUseId: null },
  ];
  switch (item.type) {
    case "commandExecution":
      return call(COMMAND_TOOL, { command: innerCommand(item.command), cwd: item.cwd ?? cwd });
    case "fileChange":
      return call(PATCH_TOOL, patchInput(item.changes, cwd));
    case "mcpToolCall":
      return call(`mcp__${item.server}__${item.tool}`, item.arguments ?? {});
    case "webSearch":
      return call("WebSearch", { query: item.query ?? "" });
    case "subAgentActivity":
      return item.kind === "started"
        ? call("Agent", { description: subagentTitle(item.agentPath) })
        : [];
    default:
      return [];
  }
}

function completed(item: Item, cwd: string): AgentEvent[] {
  const result = (output: string, isError: boolean, denied = false): AgentEvent => ({
    type: "tool_result",
    toolCallId: item.id,
    output,
    isError,
    denied,
  });
  switch (item.type) {
    case "agentMessage":
      return [
        {
          type: "message",
          messageId: item.id,
          role: "assistant",
          text: item.text,
          ...(item.questions?.length && {
            questions: item.questions.map(({ title, options }, i) => ({
              id: `q${i}`,
              header: "",
              question: title,
              options: (options ?? []).map((label) => ({ label, description: "" })),
              multiple: false,
              secret: false,
            })),
          }),
        },
      ];
    case "commandExecution": {
      const denied = item.status === "declined";
      const failed = item.status === "failed" || (item.exitCode ?? 0) !== 0;
      return [result(item.aggregatedOutput ?? "", failed && !denied, denied)];
    }
    case "fileChange": {
      if (item.status !== "completed") {
        return [result("", item.status === "failed", item.status === "declined")];
      }
      const { changes } = patchInput(item.changes, cwd);
      const moved = item.changes
        .map((c) => c.kind.move_path)
        .filter((p): p is string => Boolean(p))
        .map((p) => (isAbsolute(p) ? p : resolve(cwd, p)));
      return [
        ...[...changes.map((c) => c.path), ...moved].map(
          (path): AgentEvent => ({ type: "file_edit", toolCallId: item.id, path }),
        ),
        result(`Changed ${changes.length} file${changes.length === 1 ? "" : "s"}.`, false),
      ];
    }
    case "mcpToolCall":
      return [result(mcpOutput(item), item.status === "failed" || Boolean(item.error))];
    case "webSearch":
      return [result("", false)];
    case "subAgentActivity":
      return item.kind === "started" ? [result("", false)] : [];
  }
}

/**
 * Turns one Codex thread's app-server notifications into Nok events, for one turn at a time.
 * Notifications for other threads are dropped; rate limits are account-wide and always kept.
 */
export function createCodexNormalizer({ threadId, cwd }: { threadId: string; cwd: string }) {
  const inputs = new Map<string, unknown>();
  const commands = new Set<string>();
  const mine = (params: { threadId: string }) => params.threadId === threadId;

  function push(method: string, params: unknown): AgentEvent[] {
    switch (method) {
      case "item/started":
      case "item/completed": {
        const note = ItemNotification.safeParse(params);
        if (!note.success || !mine(note.data)) return [];
        const item = Item.safeParse(note.data.item);
        if (!item.success) return [];
        if (item.data.type === "commandExecution") {
          if (method === "item/started") commands.add(item.data.id);
          else commands.delete(item.data.id);
        }
        if (method === "item/completed") return completed(item.data, cwd);
        const events = started(item.data, cwd);
        for (const e of events) if (e.type === "tool_call") inputs.set(e.toolCallId, e.input);
        return events;
      }
      case "item/agentMessage/delta": {
        const delta = MessageDelta.safeParse(params);
        if (!delta.success || !mine(delta.data)) return [];
        return [{ type: "message_delta", messageId: delta.data.itemId, text: delta.data.delta }];
      }
      case "turn/plan/updated": {
        const plan = PlanUpdated.safeParse(params);
        if (!plan.success || !mine(plan.data)) return [];
        return [
          {
            type: "plan",
            toolCallId: `plan-${plan.data.turnId}`,
            steps: plan.data.plan.map((s) => ({
              text: s.step,
              status: PLAN_STATUS[s.status] ?? "pending",
            })),
          },
        ];
      }
      case "thread/tokenUsage/updated": {
        const usage = TokenUsage.safeParse(params);
        if (!usage.success || !mine(usage.data)) return [];
        const { inputTokens, outputTokens } = usage.data.tokenUsage.last;
        return [{ type: "usage", inputTokens, outputTokens }];
      }
      case "account/rateLimits/updated": {
        const limits = RateLimits.safeParse(params);
        return limits.success ? [rateLimit(limits.data.rateLimits)] : [];
      }
      case "error": {
        const note = ErrorNote.safeParse(params);
        if (!note.success || !mine(note.data) || note.data.willRetry) return [];
        return errorEvents(note.data.error);
      }
      case "turn/completed": {
        const done = TurnCompleted.safeParse(params);
        if (!done.success || !mine(done.data)) return [];
        const reason = DONE[done.data.turn.status] ?? "failed";
        const { error } = done.data.turn;
        const background = [...commands].map(
          (toolCallId): AgentEvent => ({
            type: "tool_result",
            toolCallId,
            output: BACKGROUND_OUTPUT,
            isError: false,
            denied: false,
          }),
        );
        commands.clear();
        return [
          ...background,
          ...(reason === "failed" && error ? errorEvents(error) : []),
          {
            type: "done",
            reason,
            ...(reason === "completed" && { checkpoint: done.data.turn.id }),
          },
        ];
      }
      default:
        return [];
    }
  }

  // The same error can come as an `error` notification and again on turn/completed.
  let lastError: string | undefined;
  function errorEvents(error: { message: string; codexErrorInfo?: unknown }): AgentEvent[] {
    if (lastError === error.message) return [];
    lastError = error.message;
    const info = typeof error.codexErrorInfo === "string" ? error.codexErrorInfo : "";
    const limit: AgentEvent[] = LIMIT_ERRORS.has(info)
      ? [{ type: "rate_limit", status: "limited", window: null, usedPercent: 100, resetsAt: null }]
      : [];
    return [...limit, { type: "error", message: error.message }];
  }

  return {
    push,
    /** The tool input from item/started, so an approval can show what it approves. */
    inputFor: (itemId: string) => inputs.get(itemId),
  };
}
