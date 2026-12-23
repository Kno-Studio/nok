import { readFile } from "node:fs/promises";
import type { AgentEvent } from "@nok/contracts";
import { createAsyncQueue } from "../../lib/async-queue.ts";
import { type RpcFailure, rpcFailure } from "../../lib/json-rpc.ts";
import { MCP_SERVER_NAME } from "../../mcp/host.ts";
import type { RunTurn, TurnInput } from "../types.ts";
import { acpCopy } from "./copy.ts";
import { editsStayInRepos } from "./edits.ts";
import { createAcpNormalizer } from "./normalize.ts";
import type { AcpProfile } from "./profile.ts";
import { PermissionAsk, PromptReply, SessionUpdate, ToolCall } from "./schema.ts";
import type { AcpSession, AcpSessions } from "./session.ts";
import { exitCodeOf } from "./tools.ts";

export interface AcpAdapterOptions {
  profile: AcpProfile;
  sessions: AcpSessions;
  /** How long a stopped turn may take to end before its process is closed. */
  cancelAfterMs?: number;
}

const AUTH_REQUIRED = -32000;
const NOK_TOOL = `mcp__${MCP_SERVER_NAME}__`;

type Normalizer = ReturnType<typeof createAcpNormalizer>;

async function promptBlocks({ prompt, images = [] }: TurnInput) {
  const blocks = await Promise.all(
    images.map(async ({ path, mime }) => ({
      type: "image",
      mimeType: mime,
      data: (await readFile(path)).toString("base64"),
    })),
  );
  return [...blocks, ...(prompt ? [{ type: "text", text: prompt }] : [])];
}

export function createAcpAdapter({
  profile,
  sessions,
  cancelAfterMs = 5_000,
}: AcpAdapterOptions): RunTurn {
  const copy = acpCopy(profile.name);
  const messageOf = (err: unknown) => {
    if ((err as RpcFailure)?.code === AUTH_REQUIRED) return copy.notSignedIn;
    const { data } = (err ?? {}) as RpcFailure;
    const detail =
      typeof data === "string" ? data : (data as { message?: unknown } | null)?.message;
    if (typeof detail === "string" && detail) return detail;
    return err instanceof Error ? err.message : String(err);
  };

  async function* runTurn(input: TurnInput): AsyncIterable<AgentEvent> {
    if (!input.repos[0]) {
      yield { type: "error", message: copy.noRepos };
      yield { type: "done", reason: "failed" };
      return;
    }
    let session: AcpSession | undefined;
    try {
      const opened = await sessions.open(input);
      session = opened.session;
      if (opened.fresh) {
        yield { type: "session_started", provider: profile.id, sessionId: session.sessionId };
      }
      await session.configure(input);
      const prompt = await promptBlocks(input);
      if (input.signal?.aborted) yield { type: "done", reason: "interrupted" };
      else yield* takeTurn(session, input, prompt, input.repos[0].path);
    } catch (err) {
      yield { type: "error", message: messageOf(err) };
      yield { type: "done", reason: "failed" };
    } finally {
      if (session) {
        session.busy = false;
        session.settle();
      }
    }
  }

  function takeTurn(session: AcpSession, input: TurnInput, prompt: object[], cwd: string) {
    const { rpc, sessionId } = session;
    const queue = createAsyncQueue<AgentEvent>();
    const normalizer = createAcpNormalizer({ profile, sessionId, cwd });
    const emit = (events: AgentEvent[]) => {
      for (const event of events) queue.push(event);
    };
    const stopListening = rpc.onNotification((method, params) => {
      const note = method === "session/update" ? SessionUpdate.safeParse(params).data : undefined;
      if (note?.sessionId === sessionId) emit(normalizer.push(note.update));
    });
    rpc.setRequestHandler((method, params) => {
      if (method !== "session/request_permission") {
        return Promise.reject(rpcFailure(`Nok doesn't support ${method}.`, -32601));
      }
      return answer(PermissionAsk.parse(params), input, normalizer, emit);
    });

    let forced: ReturnType<typeof setTimeout> | undefined;
    const interrupt = () => {
      rpc.notify("session/cancel", { sessionId });
      forced = setTimeout(session.close, cancelAfterMs);
    };
    input.signal?.addEventListener("abort", interrupt, { once: true });

    const finish = (reason: "completed" | "interrupted" | "failed", error?: string) => {
      clearTimeout(forced);
      stopListening();
      input.signal?.removeEventListener("abort", interrupt);
      rpc.setRequestHandler((method) =>
        Promise.reject(rpcFailure(`No turn is waiting on ${method}.`, -32601)),
      );
      const { events, running } = normalizer.end(reason !== "completed");
      emit(events);
      for (const call of running) followJob(session, input, call, cwd);
      if (error) emit([{ type: "error", message: error }]);
      emit([{ type: "done", reason }]);
      queue.end();
    };

    rpc
      .request("session/prompt", { sessionId, prompt })
      .then((reply) => {
        const { stopReason, usage, _meta } = PromptReply.parse(reply);
        const own = usage ? undefined : profile.usage?.(_meta);
        if (own) emit([{ type: "usage", ...own }]);
        if (usage) {
          const cached = (usage.cachedReadTokens ?? 0) + (usage.cachedWriteTokens ?? 0);
          emit([
            {
              type: "usage",
              inputTokens: usage.inputTokens + cached,
              outputTokens: usage.outputTokens,
            },
          ]);
        }
        if (stopReason === "end_turn") finish("completed");
        else if (stopReason === "cancelled") finish("interrupted");
        else finish("failed", copy.cutShort(stopReason));
      })
      .catch((err) => {
        if (input.signal?.aborted) finish("interrupted");
        else finish("failed", messageOf(err));
      });
    return queue;
  }

  async function answer(
    { toolCall, options }: PermissionAsk,
    input: TurnInput,
    normalizer: Normalizer,
    emit: (events: AgentEvent[]) => void,
  ) {
    const { tool, edits, events } = normalizer.ask(toolCall);
    emit(events);
    const { toolCallId } = toolCall;
    // Nok's own tools ask the user themselves, so the agent's question would be a repeat.
    const preApproved =
      input.permission === "full_access" ||
      tool.name.startsWith(NOK_TOOL) ||
      (profile.nokAcceptsEdits &&
        (input.permission === "auto_edit" || input.permission === "auto") &&
        (await editsStayInRepos(edits, input.repos)));
    const decision = preApproved
      ? { allow: true }
      : await input.requestApproval?.({ toolName: tool.name, input: tool.input, toolCallId });
    if (input.signal?.aborted) return { outcome: { outcome: "cancelled" } };
    if (!decision?.allow) normalizer.deny(toolCallId);
    // Only ever "once": what may run without asking is Nok's setting, not the agent's.
    const option = options.find((o) => o.kind === (decision?.allow ? "allow_once" : "reject_once"));
    return {
      outcome: option
        ? { outcome: "selected", optionId: option.optionId }
        : { outcome: "cancelled" },
    };
  }

  /** The agent can't stop one command by itself, so stopping a job closes its process. */
  function followJob(session: AcpSession, input: TurnInput, call: ToolCall, cwd: string) {
    const tool = profile.mapTool?.(call)?.input as { command?: string; cwd?: string } | undefined;
    const command = tool?.command ?? call.title ?? "Command";
    const job = input.startJob?.({ command, cwd: tool?.cwd ?? cwd, stop: session.retire });
    if (!job) return;
    const { toolCallId } = call;
    session.jobs.add(toolCallId);
    const over = (exitCode: number | null) => {
      off();
      if (!session.jobs.delete(toolCallId)) return;
      job.exit(exitCode);
      session.settle();
    };
    const off = session.rpc.onNotification((_, params) => {
      const update = ToolCall.safeParse(SessionUpdate.safeParse(params).data?.update).data;
      if (update?.toolCallId !== toolCallId) return;
      if (update.status === "completed" || update.status === "failed") over(exitCodeOf(update));
    });
    void session.exited.then(() => over(null));
  }

  return runTurn;
}
