import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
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

function inGitRepo(folder: string): boolean {
  if (existsSync(join(folder, ".git"))) return true;
  const parent = dirname(folder);
  return parent !== folder && inGitRepo(parent);
}

/**
 * In a repo, ripgrep reads the ignore files git would. A plain folder's .gitignore counts too, or
 * node_modules would fill the list, but not those of the folders around it.
 */
const ignoreArgs = (cwd: string) =>
  inGitRepo(cwd) ? [] : ["--no-require-git", "--no-ignore-parent"];

export function runRg(
  args: string[],
  { cwd, maxLines, timeoutMs = 10_000 }: { cwd: string; maxLines: number; timeoutMs?: number },
): Promise<RgResult> {
  return new Promise((resolve) => {
    const child = spawn(binary, [...ignoreArgs(cwd), ...args], {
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
