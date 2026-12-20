import { execFile } from "node:child_process";
import type { AgentStatus } from "@nok/contracts";
import { z } from "zod";
import { claudeCopy } from "./copy.ts";
import { CLAUDE_MODELS } from "./models.ts";

/** Only `loggedIn` is read. The command also prints account details; Nok ignores them. */
const AuthStatus = z.looseObject({ loggedIn: z.boolean() });

export type ExecText = (command: string, args: string[]) => Promise<string>;

const defaultExec: ExecText = (command, args) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { timeout: 10_000 }, (err, stdout) =>
      err ? reject(err) : resolve(stdout),
    );
  });

/** Is `claude` installed and signed in? Uses the CLI's own commands, never its credential files. */
export async function detectClaude(
  exec: ExecText = defaultExec,
  command = "claude",
): Promise<AgentStatus> {
  let version: string;
  try {
    version = (await exec(command, ["--version"])).trim().split(" ")[0] ?? "";
  } catch {
    return {
      installed: false,
      version: null,
      signedIn: false,
      message: claudeCopy.notInstalled,
      models: CLAUDE_MODELS,
    };
  }

  let signedIn = false;
  try {
    const parsed = AuthStatus.safeParse(
      JSON.parse(await exec(command, ["auth", "status", "--json"])),
    );
    signedIn = parsed.success && parsed.data.loggedIn;
  } catch {
    signedIn = false;
  }
  return {
    installed: true,
    version,
    signedIn,
    message: signedIn ? null : claudeCopy.notSignedIn,
    models: CLAUDE_MODELS,
  };
}
