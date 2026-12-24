import { homedir } from "node:os";
import { join } from "node:path";
import type { SpawnPty } from "./terminals.ts";

const MARK = "__NOK_PATH__";
const TIMEOUT_MS = 5_000;

/**
 * The PATH a new terminal gets, which an installer may just have changed. Asked in a pty, as an
 * interactive shell would take over the terminal that Nok itself runs in.
 */
export function readShellPath(
  spawn: SpawnPty,
  shell: string,
  env: Record<string, string>,
): Promise<string | undefined> {
  return new Promise((resolve) => {
    let out = "";
    // Wide enough that no line wraps.
    const size = { cols: 1000, rows: 30 };
    const args = ["-ilc", `printf '${MARK}%s${MARK}' "$PATH"`];
    const pty = spawn(shell, args, { cwd: homedir(), ...size, env });
    const timer = setTimeout(() => {
      pty.kill();
      resolve(undefined);
    }, TIMEOUT_MS);
    pty.onData((data) => {
      out += data;
    });
    pty.onExit(() => {
      clearTimeout(timer);
      resolve(out.split(MARK)[1] || undefined);
    });
  });
}

/** Adds the shell's folders, and the one installers use without always adding it to PATH. */
export function widenPath(current = "", shellPath = ""): string {
  const parts = [...shellPath.split(":"), ...current.split(":"), join(homedir(), ".local/bin")];
  return [...new Set(parts.filter(Boolean))].join(":");
}
