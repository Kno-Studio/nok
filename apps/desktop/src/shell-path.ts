import { execFileSync } from "node:child_process";

const MARK = "__NOK_PATH__";

/**
 * Apps opened from Finder or the dock get a bare PATH, so `claude` and editor CLIs installed
 * by the user aren't found. Ask the login shell for the PATH it would give a terminal.
 */
export function loginShellPath(shell = process.env.SHELL || "/bin/zsh"): string | undefined {
  try {
    const out = execFileSync(shell, ["-ilc", `printf '${MARK}%s${MARK}' "$PATH"`], {
      encoding: "utf8",
      timeout: 5000,
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out.split(MARK)[1] || undefined;
  } catch {
    return undefined;
  }
}

/** Shell entries first, then anything already on PATH, without duplicates. */
export function mergePath(shellPath: string | undefined, current = ""): string {
  const parts = [...(shellPath ?? "").split(":"), ...current.split(":")].filter(Boolean);
  return [...new Set(parts)].join(":");
}
