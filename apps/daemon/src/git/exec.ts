import { execFile } from "node:child_process";

export interface GitOptions {
  /** Exit codes that still count as success (e.g. 1 from `git diff --no-index`). */
  okCodes?: number[];
}

/**
 * Runs git in `cwd` and returns stdout untrimmed. Throws an Error whose message is git's own
 * first line of stderr, so callers can show it.
 */
export function git(cwd: string, args: string[], { okCodes = [0] }: GitOptions = {}) {
  return new Promise<string>((resolve, reject) => {
    execFile(
      "git",
      ["-c", "core.quotePath=false", ...args],
      { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
      (err, stdout, stderr) => {
        const code = err && typeof err.code === "number" ? err.code : err ? -1 : 0;
        if (okCodes.includes(code)) return resolve(stdout);
        const line = stderr.split("\n").find((l) => l.trim()) ?? err?.message ?? "git failed";
        reject(new Error(line.replace(/^(fatal|error): /, "").trim()));
      },
    );
  });
}

/** The current branch, or null when HEAD is detached. Never throws. */
export async function currentBranch(cwd: string): Promise<string | null> {
  const out = await git(cwd, ["symbolic-ref", "--short", "-q", "HEAD"]).catch(() => "");
  return out.trim() || null;
}
