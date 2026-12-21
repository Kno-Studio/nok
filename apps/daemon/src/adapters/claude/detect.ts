import { execFile } from "node:child_process";
import type { AgentModel, AgentStatus } from "@nok/contracts";
import { z } from "zod";
import { claudeCopy, claudeFix } from "./copy.ts";
import { DEFAULT_ONLY } from "./models.ts";

/** Only `loggedIn` and the plan are read. The command also prints account details; Nok ignores them. */
const AuthStatus = z.looseObject({
  loggedIn: z.boolean(),
  subscriptionType: z.string().optional(),
});

const PLANS: Record<string, string> = {
  pro: "Claude Pro",
  max: "Claude Max",
  team: "Claude Team",
  enterprise: "Claude Enterprise",
};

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
  listModels: () => Promise<AgentModel[]> = async () => [],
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
      fix: claudeFix.install,
      models: DEFAULT_ONLY,
      plan: null,
    };
  }

  let signedIn = false;
  let plan: string | null = null;
  try {
    const parsed = AuthStatus.safeParse(
      JSON.parse(await exec(command, ["auth", "status", "--json"])),
    );
    signedIn = parsed.success && parsed.data.loggedIn;
    plan = (parsed.success && PLANS[parsed.data.subscriptionType ?? ""]) || null;
  } catch {
    signedIn = false;
  }
  const models = signedIn ? await listModels() : [];
  return {
    installed: true,
    version,
    signedIn,
    message: signedIn ? null : claudeCopy.notSignedIn,
    fix: signedIn ? null : claudeFix.signIn,
    models: models.length > 0 ? models : DEFAULT_ONLY,
    plan,
  };
}
