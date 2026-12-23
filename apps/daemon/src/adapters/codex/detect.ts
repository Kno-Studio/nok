import { execFile } from "node:child_process";
import type { AgentModel, AgentStatus } from "@nok/contracts";
import { isNewer } from "../../agents/updates.ts";
import type { AppServerPool } from "./app-server.ts";
import { codexCopy, codexFix } from "./copy.ts";
import type { ModelListParams } from "./protocol/index.ts";
import { AccountReply, ModelPage } from "./schema.ts";

export type ExecText = (command: string, args: string[]) => Promise<string>;

const defaultExec: ExecText = (command, args) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { timeout: 10_000 }, (err, stdout) =>
      err ? reject(err) : resolve(stdout),
    );
  });

const PLANS: Record<string, string> = {
  free: "ChatGPT Free",
  go: "ChatGPT Go",
  plus: "ChatGPT Plus",
  pro: "ChatGPT Pro",
  team: "ChatGPT Business",
  business: "ChatGPT Business",
  enterprise: "ChatGPT Enterprise",
  edu: "ChatGPT Edu",
};

export const CODEX_DEFAULT: AgentModel = {
  id: "default",
  label: "Default",
  description: "Codex's own default",
  more: false,
};

const MAX_PAGES = 5;

/** The model picker's list, from the app-server's `model/list`. */
export async function listCodexModels(pool: AppServerPool): Promise<AgentModel[]> {
  const { rpc } = await pool.connect();
  const models: AgentModel[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const params: ModelListParams = { cursor };
    const reply = ModelPage.parse(await rpc.request("model/list", params));
    for (const m of reply.data) {
      const effort = {
        efforts: m.supportedReasoningEfforts?.map((e) => e.reasoningEffort),
        defaultEffort: m.defaultReasoningEffort,
      };
      if (m.isDefault) models.unshift({ ...CODEX_DEFAULT, ...effort });
      if (m.hidden) continue;
      models.push({
        id: m.model,
        label: m.displayName,
        description: m.description ?? null,
        more: false,
        ...effort,
      });
    }
    cursor = reply.nextCursor ?? null;
    if (!cursor) break;
  }
  return models;
}

/**
 * Is `codex` installed and signed in? Asks the CLI and its app-server (`account/read`); never
 * opens ~/.codex/auth.json or touches a token.
 */
export async function detectCodex({
  pool,
  exec = defaultExec,
  command = "codex",
  listModels = () => listCodexModels(pool),
  latest = async () => null,
}: {
  pool: AppServerPool;
  exec?: ExecText;
  command?: string;
  listModels?: (version: string) => Promise<AgentModel[]>;
  latest?: () => Promise<string | null>;
}): Promise<AgentStatus> {
  let version: string;
  try {
    version = (await exec(command, ["--version"])).trim().split(/\s+/).at(-1) ?? "";
  } catch {
    return {
      installed: false,
      version: null,
      signedIn: false,
      message: codexCopy.notInstalled,
      fix: codexFix.install,
      update: null,
      models: [CODEX_DEFAULT],
      plan: null,
      reportsLimits: true,
    };
  }

  let account: { type: string; planType?: string | null } | null = null;
  let message: string | null = codexCopy.notSignedIn;
  try {
    const { rpc } = await pool.connect();
    account = AccountReply.parse(await rpc.request("account/read", {})).account;
  } catch (err) {
    message = err instanceof Error ? err.message : String(err);
  }
  const signedIn = account !== null;
  const plan = !account
    ? null
    : account.type === "apiKey"
      ? "API key"
      : (PLANS[account.planType ?? ""] ?? null);
  const [models, newest] = await Promise.all([
    signedIn ? listModels(version).catch(() => []) : [],
    latest(),
  ]);
  return {
    installed: true,
    version,
    signedIn,
    message: signedIn ? null : message,
    fix: message === codexCopy.notSignedIn && !signedIn ? codexFix.signIn : null,
    update:
      newest && isNewer(newest, version) ? { version: newest, command: codexFix.update } : null,
    models: models.some((m) => m.id === CODEX_DEFAULT.id) ? models : [CODEX_DEFAULT, ...models],
    plan,
    reportsLimits: true,
  };
}
