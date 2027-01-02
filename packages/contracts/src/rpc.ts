import { z } from "zod";
import { agentMethods } from "./methods/agents.ts";
import { BrowserPush, browserMethods } from "./methods/browser.ts";
import { commitMethods } from "./methods/commits.ts";
import { fileMethods } from "./methods/files.ts";
import { profileMethods } from "./methods/profiles.ts";
import { pullMethods } from "./methods/pulls.ts";
import { ruleMethods } from "./methods/rules.ts";
import { serverMethods } from "./methods/servers.ts";
import { setupMethods } from "./methods/setup.ts";
import { spaceMethods } from "./methods/spaces.ts";
import { systemMethods } from "./methods/system.ts";
import { TerminalPush, terminalMethods } from "./methods/terminal.ts";
import { threadMethods } from "./methods/threads.ts";
import { Profile } from "./profiles.ts";
import { ThreadPush } from "./pushes.ts";
import { Space } from "./spaces.ts";

/** Every RPC method. Each domain keeps its own file in ./methods, so changes don't collide. */
export const rpcMethods = {
  ...systemMethods,
  ...agentMethods,
  ...threadMethods,
  ...spaceMethods,
  ...terminalMethods,
  ...browserMethods,
  ...serverMethods,
  ...commitMethods,
  ...fileMethods,
  ...profileMethods,
  ...pullMethods,
  ...ruleMethods,
  ...setupMethods,
} as const;

export type RpcMethod = keyof typeof rpcMethods;
export type RpcParams<M extends RpcMethod> = z.infer<(typeof rpcMethods)[M]["params"]>;
/** What a client sends: fields with a default may be left out. */
export type RpcInput<M extends RpcMethod> = z.input<(typeof rpcMethods)[M]["params"]>;
export type RpcResult<M extends RpcMethod> = z.infer<(typeof rpcMethods)[M]["result"]>;

const RequestId = z.string().min(1);

export type ClientRequest = {
  [M in RpcMethod]: { id: string; method: M; params: RpcParams<M> };
}[RpcMethod];

const methodNames = Object.keys(rpcMethods) as RpcMethod[];
const requestSchemas = methodNames.map((method) =>
  z.object({ id: RequestId, method: z.literal(method), params: rpcMethods[method].params }),
);

/** Built from rpcMethods, so a new method needs no second entry here. */
export const ClientRequest = z.discriminatedUnion(
  "method",
  requestSchemas as [(typeof requestSchemas)[number], ...(typeof requestSchemas)[number][]],
) as unknown as z.ZodType<ClientRequest>;

export const RpcErrorCode = z.enum(["bad_request", "not_found", "busy", "internal"]);
export type RpcErrorCode = z.infer<typeof RpcErrorCode>;

export const ServerMessage = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("result"), id: RequestId, result: z.unknown() }),
  z.object({
    kind: z.literal("error"),
    id: RequestId.nullable(),
    error: z.object({ code: RpcErrorCode, message: z.string() }),
  }),
  ...ThreadPush.options,
  ...TerminalPush.options,
  BrowserPush,
  z.object({ kind: z.literal("spaces_changed"), spaces: z.array(Space) }),
  z.object({ kind: z.literal("profiles_changed"), profiles: z.array(Profile) }),
]);
export type ServerMessage = z.infer<typeof ServerMessage>;
