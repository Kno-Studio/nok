import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { rgPath } from "@vscode/ripgrep";

export interface RgResult {
  lines: string[];
  /** True when output was cut at the line limit or the time limit. */
  truncated: boolean;
  error: string | null;
}

/**
 * Runs the bundled ripgrep and collects up to `maxLines` lines of output.
 * Exit code 1 (no matches) is not an error.
 */
export function runRg(
  args: string[],
  { cwd, maxLines, timeoutMs = 10_000 }: { cwd: string; maxLines: number; timeoutMs?: number },
): Promise<RgResult> {
  return new Promise((resolve) => {
    const child = spawn(rgPath, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
    const lines: string[] = [];
    let truncated = false;
    let stderr = "";
    const timer = setTimeout(() => {
      truncated = true;
      child.kill();
    }, timeoutMs);

    createInterface({ input: child.stdout }).on("line", (line) => {
      if (lines.length < maxLines) lines.push(line);
      else if (!truncated) {
        truncated = true;
        child.kill();
      }
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < 2000) stderr += chunk.toString();
    });
    child.once("error", (err) => {
      clearTimeout(timer);
      resolve({ lines, truncated, error: err.message });
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      const failed = !truncated && code !== null && code > 1;
      resolve({
        lines,
        truncated,
        error: failed ? stderr.trim() || `ripgrep exited ${code}` : null,
      });
    });
  });
}
