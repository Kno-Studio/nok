import { execFile } from "node:child_process";
import type { AgentModel, AgentStatus } from "@nok/contracts";
import { acpCopy } from "./copy.ts";
import type { AcpProfile } from "./profile.ts";

export type ExecText = (command: string, args: string[]) => Promise<string>;

export const execText: ExecText = (command, args) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { timeout: 30_000 }, (err, stdout) =>
      err ? reject(err) : resolve(stdout),
    ).stdin?.end();
  });

const defaultModel = (name: string): AgentModel => ({
  id: "default",
  label: "Default",
  description: `${name}'s own default`,
  more: false,
});

/** Is it installed and signed in? Asks the CLI itself, never its credential files. */
export async function detectAcp({
  profile,
  command = profile.command,
  exec = execText,
  listModels,
  patienceMs = 1_500,
}: {
  profile: AcpProfile;
  command?: string;
  exec?: ExecText;
  listModels: (version: string) => Promise<AgentModel[]>;
  /** Models can take a while. Past this, the list comes with the next check. */
  patienceMs?: number;
}): Promise<AgentStatus> {
  const copy = acpCopy(profile.name);
  const status: AgentStatus = {
    installed: false,
    version: null,
    signedIn: false,
    message: copy.notInstalled,
    fix: profile.install,
    update: null,
    models: [defaultModel(profile.name)],
    plan: null,
    reportsLimits: false,
  };
  let version: string;
  try {
    const output = (await exec(command, ["--version"])).trim();
    version = /\d+\.\d+\.\d+\S*/.exec(output)?.[0] ?? output;
  } catch {
    return status;
  }
  const signedIn = await exec(command, profile.statusArgs).then(
    (output) => profile.signedIn?.(output) ?? true,
    () => false,
  );
  const found = { ...status, installed: true, version };
  if (!signedIn) return { ...found, message: copy.notSignedIn, fix: profile.signIn };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const models = await Promise.race([
    listModels(version).catch(() => []),
    new Promise<AgentModel[]>((resolve) => {
      timer = setTimeout(resolve, patienceMs, []);
    }),
  ]);
  clearTimeout(timer);
  return { ...found, signedIn, message: null, fix: null, models: [...status.models, ...models] };
}
