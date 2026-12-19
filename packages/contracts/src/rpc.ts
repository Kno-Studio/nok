import { z } from "zod";
import { AgentEvent } from "./events.ts";
import { PROTOCOL_VERSION } from "./product.ts";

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
    }),
  },
} as const;

export type RpcMethod = keyof typeof rpcMethods;
export type RpcParams<M extends RpcMethod> = z.infer<(typeof rpcMethods)[M]["params"]>;
export type RpcResult<M extends RpcMethod> = z.infer<(typeof rpcMethods)[M]["result"]>;

const RequestId = z.string().min(1);

/** Client → daemon. */
export const ClientRequest = z.discriminatedUnion("method", [
  z.object({ id: RequestId, method: z.literal("ping"), params: rpcMethods.ping.params }),
  z.object({ id: RequestId, method: z.literal("hello"), params: rpcMethods.hello.params }),
]);
export type ClientRequest = z.infer<typeof ClientRequest>;

export const RpcErrorCode = z.enum(["bad_request", "unknown_method", "internal"]);
export type RpcErrorCode = z.infer<typeof RpcErrorCode>;

/** Daemon → client. */
export const ServerMessage = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("result"), id: RequestId, result: z.unknown() }),
  z.object({
    kind: z.literal("error"),
    id: RequestId.nullable(),
    error: z.object({ code: RpcErrorCode, message: z.string() }),
  }),
  z.object({ kind: z.literal("event"), threadId: z.string(), event: AgentEvent }),
]);
export type ServerMessage = z.infer<typeof ServerMessage>;
