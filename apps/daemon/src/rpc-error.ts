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
