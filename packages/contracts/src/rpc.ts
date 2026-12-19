import { z } from "zod";
import { AgentEvent } from "./events.ts";
import { PROTOCOL_VERSION } from "./product.ts";

const Ok = z.object({ ok: z.literal(true) });
const ThreadId = z.string().min(1);
const Prompt = z.string().trim().min(1).max(100_000);

/** Whether the agent CLI is installed and signed in. `message` is one line of plain copy when not. */
export const AgentStatus = z.object({
  installed: z.boolean(),
  version: z.string().nullable(),
  signedIn: z.boolean(),
  message: z.string().nullable(),
});
export type AgentStatus = z.infer<typeof AgentStatus>;

/** Every RPC method: its params and its result. Add a method here first, then handle it in the daemon. */
export const rpcMethods = {
  ping: {
    params: z.object({}),
    result: z.object({ pong: z.literal(true), at: z.number() }),
  },
  hello: {
    params: z.object({ client: z.string().min(1) }),
    result: z.object({
      protocolVersion: z.literal(PROTOCOL_VERSION),
      daemonVersion: z.string(),
      /** The repo threads run in until workspaces exist. */
      repo: z.object({ path: z.string(), name: z.string() }),
    }),
  },
  "agent.status": {
    params: z.object({}),
    result: AgentStatus,
  },
  "thread.start": {
    params: z.object({ prompt: Prompt }),
    result: z.object({ threadId: ThreadId }),
  },
  "thread.send": {
    params: z.object({ threadId: ThreadId, prompt: Prompt }),
    result: Ok,
  },
  "thread.interrupt": {
    params: z.object({ threadId: ThreadId }),
    result: Ok,
  },
} as const;

export type RpcMethod = keyof typeof rpcMethods;
export type RpcParams<M extends RpcMethod> = z.infer<(typeof rpcMethods)[M]["params"]>;
export type RpcResult<M extends RpcMethod> = z.infer<(typeof rpcMethods)[M]["result"]>;

const RequestId = z.string().min(1);

const m = rpcMethods;

/** Client → daemon. One entry per method, so TypeScript narrows params by `method`. */
export const ClientRequest = z.discriminatedUnion("method", [
  z.object({ id: RequestId, method: z.literal("ping"), params: m.ping.params }),
  z.object({ id: RequestId, method: z.literal("hello"), params: m.hello.params }),
  z.object({ id: RequestId, method: z.literal("agent.status"), params: m["agent.status"].params }),
  z.object({ id: RequestId, method: z.literal("thread.start"), params: m["thread.start"].params }),
  z.object({ id: RequestId, method: z.literal("thread.send"), params: m["thread.send"].params }),
  z.object({
    id: RequestId,
    method: z.literal("thread.interrupt"),
    params: m["thread.interrupt"].params,
  }),
]);
export type ClientRequest = z.infer<typeof ClientRequest>;

export const RpcErrorCode = z.enum(["bad_request", "not_found", "busy", "internal"]);
export type RpcErrorCode = z.infer<typeof RpcErrorCode>;

/** running: a turn is in progress. idle: waiting for the user. failed: the last turn errored. */
export const ThreadStatus = z.enum(["running", "idle", "failed"]);
export type ThreadStatus = z.infer<typeof ThreadStatus>;

/** Daemon → client. */
export const ServerMessage = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("result"), id: RequestId, result: z.unknown() }),
  z.object({
    kind: z.literal("error"),
    id: RequestId.nullable(),
    error: z.object({ code: RpcErrorCode, message: z.string() }),
  }),
  z.object({ kind: z.literal("event"), threadId: ThreadId, event: AgentEvent }),
  z.object({
    kind: z.literal("thread_status"),
    threadId: ThreadId,
    status: ThreadStatus,
    /** When the current turn started (ms since epoch); null when idle or failed. */
    turnStartedAt: z.number().nullable(),
  }),
]);
export type ServerMessage = z.infer<typeof ServerMessage>;
