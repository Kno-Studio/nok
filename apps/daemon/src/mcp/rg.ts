import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { rgPath } from "@vscode/ripgrep";

let binary = rgPath;

/** Points at a ripgrep outside node_modules, e.g. inside a packaged app. */
export function useRgBinary(path: string): void {
  binary = path;
}

export interface RgResult {
  lines: string[];
  truncated: boolean;
  error: string | null;
}

export function runRg(
  args: string[],
  { cwd, maxLines, timeoutMs = 10_000 }: { cwd: string; maxLines: number; timeoutMs?: number },
): Promise<RgResult> {
  return new Promise((resolve) => {
    // A plain folder's .gitignore counts too, or node_modules would fill the list.
    const child = spawn(binary, ["--no-require-git", ...args], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
    });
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
