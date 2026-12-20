import { realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import { rpcError } from "../rpc-error.ts";

/**
 * Resolves `path` inside `root`, following symlinks, and refuses anything that lands outside
 * it. Callers only ever touch the returned path.
 */
export async function confine(root: string, path: string): Promise<string> {
  if (isAbsolute(path) || path.includes("\0"))
    throw rpcError("bad_request", "Use a path inside the repo.");
  const realRoot = await realpath(root);
  let real: string;
  try {
    real = await realpath(resolve(realRoot, path));
  } catch {
    throw rpcError("not_found", `${path} doesn’t exist.`);
  }
  const rel = relative(realRoot, real);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) {
    throw rpcError("bad_request", `${path} is outside the repo.`);
  }
  return real;
}
