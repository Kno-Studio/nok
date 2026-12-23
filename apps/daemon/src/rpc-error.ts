import type { RpcErrorCode } from "@nok/contracts";

export interface RpcError extends Error {
  code: RpcErrorCode;
}

export function rpcError(code: RpcErrorCode, message: string): RpcError {
  return Object.assign(new Error(message), { code });
}

export function isRpcError(err: unknown): err is RpcError {
  return err instanceof Error && "code" in err && typeof err.code === "string";
}

/** Takes only `never`, so a method with no case above fails typecheck. */
export function unhandled(req: never): never {
  throw rpcError("bad_request", `Unknown method ${(req as { method: string }).method}.`);
}
