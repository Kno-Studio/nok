import type { AgentEvent, PlanStep } from "@nok/contracts";
import type { AcpProfile, MappedTool } from "./profile.ts";
import { type ToolCall, Update } from "./schema.ts";
import { diffsOf, exitCodeOf, mapTool, outputOf } from "./tools.ts";

export const BACKGROUND_OUTPUT = "Still running in the background. See the Terminal tab.";

const ENDED = new Set(["completed", "failed"]);

const planStatus = (status: string): PlanStep["status"] =>
  status === "completed" || status === "in_progress" ? status : "pending";

interface Call {
  call: ToolCall;
  tool: MappedTool;
  announced: boolean;
}

/** Turns one session's updates into Nok events, for one turn at a time. */
export function createAcpNormalizer({
  profile,
  sessionId,
  cwd,
}: {
  profile: AcpProfile;
  sessionId: string;
  cwd: string;
}) {
  const calls = new Map<string, Call>();
  const denied = new Set<string>();
  let writing: { id: string; text: string } | undefined;
  let unnamed = 0;

  // An update carries only what changed, so each is laid over what came before.
  function track(update: ToolCall): Call {
    const before = calls.get(update.toolCallId);
    const given = Object.fromEntries(Object.entries(update).filter(([, v]) => v != null));
    const call = { ...before?.call, ...given } as ToolCall;
    const tool = before?.announced ? before.tool : mapTool(call, profile, cwd);
    const entry = { call, tool, announced: before?.announced ?? false };
    calls.set(call.toolCallId, entry);
    return entry;
  }

  function endMessage(): AgentEvent[] {
    if (!writing) return [];
    const { id, text } = writing;
    writing = undefined;
    return [{ type: "message", messageId: id, role: "assistant", text }];
  }

  function announce(entry: Call): AgentEvent[] {
    if (entry.announced) return [];
    entry.announced = true;
    const { name, input } = entry.tool;
    const { toolCallId } = entry.call;
    return [...endMessage(), { type: "tool_call", toolCallId, name, input, parentToolUseId: null }];
  }

  function result(entry: Call): AgentEvent[] {
    const { call } = entry;
    calls.delete(call.toolCallId);
    const wasDenied = denied.delete(call.toolCallId);
    const isError = call.status === "failed" || Boolean(exitCodeOf(call));
    const edits =
      call.status === "completed"
        ? diffsOf(call).map(
            (d): AgentEvent => ({ type: "file_edit", toolCallId: call.toolCallId, path: d.path }),
          )
        : [];
    return [
      ...announce(entry),
      ...edits,
      {
        type: "tool_result",
        toolCallId: call.toolCallId,
        output: outputOf(call, profile),
        isError: isError && !wasDenied,
        denied: wasDenied,
      },
    ];
  }

  function onTool(update: ToolCall): AgentEvent[] {
    const entry = track(update);
    const steps = profile.planSteps?.(entry.call);
    if (steps) {
      const ended = ENDED.has(entry.call.status ?? "");
      if (ended) calls.delete(update.toolCallId);
      return ended ? [] : [{ type: "plan", toolCallId: update.toolCallId, steps }];
    }
    if (ENDED.has(entry.call.status ?? "")) return result(entry);
    if (profile.isStub?.(entry.call)) return [];
    // The lines an edit changes come with its approval or its end, so its card waits for them.
    if (entry.call.kind === "edit" && diffsOf(entry.call).length === 0) return [];
    return announce(entry);
  }

  return {
    push(raw: unknown): AgentEvent[] {
      const parsed = Update.safeParse(raw);
      if (!parsed.success) return [];
      const update = parsed.data;
      switch (update.sessionUpdate) {
        case "agent_message_chunk": {
          const text = update.content.text ?? "";
          if (!text) return [];
          // Agents number messages from the start of a session, and a thread can have several.
          const id = update.messageId
            ? `${sessionId}:${update.messageId}`
            : (writing?.id ?? `${sessionId}:${Date.now()}-${unnamed++}`);
          const ended = writing && writing.id !== id ? endMessage() : [];
          writing = { id, text: (writing?.text ?? "") + text };
          return [...ended, { type: "message_delta", messageId: id, text }];
        }
        case "tool_call":
        case "tool_call_update":
          return onTool(update);
        case "plan":
          return [
            {
              type: "plan",
              toolCallId: `plan-${sessionId}`,
              steps: update.entries.map((e) => ({
                text: e.content,
                status: planStatus(e.status),
              })),
            },
          ];
      }
    },
    /** The call an approval is about, announced first so its card has something to sit under. */
    ask(call: ToolCall): { tool: MappedTool; edits: string[]; events: AgentEvent[] } {
      const entry = track(call);
      const edits = diffsOf(entry.call).map((d) => d.path);
      return { tool: entry.tool, edits, events: announce(entry) };
    },
    deny: (toolCallId: string) => void denied.add(toolCallId),
    /** Ends the turn. Commands with no result yet are still running: they come back as such. */
    end(interrupted: boolean): { events: AgentEvent[]; running: ToolCall[] } {
      const events = endMessage();
      const running: ToolCall[] = [];
      for (const { call, tool, announced } of calls.values()) {
        if (!announced) continue;
        const background = !interrupted && tool.name === "Bash";
        if (background) running.push(call);
        events.push({
          type: "tool_result",
          toolCallId: call.toolCallId,
          output: background ? BACKGROUND_OUTPUT : "",
          isError: false,
          denied: false,
        });
      }
      calls.clear();
      return { events, running };
    },
  };
}
