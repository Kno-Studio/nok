import { type ClientRequest, PROTOCOL_VERSION, type RpcResult } from "@nok/contracts";
import { DAEMON_VERSION } from "./version.ts";

/** Runs one validated request and returns its result. */
export function handleRequest(req: ClientRequest): RpcResult<ClientRequest["method"]> {
  switch (req.method) {
    case "ping":
      return { pong: true, at: Date.now() };
    case "hello":
      return { protocolVersion: PROTOCOL_VERSION, daemonVersion: DAEMON_VERSION };
  }
}
